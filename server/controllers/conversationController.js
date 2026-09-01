import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import Notice from "../models/notis.js";
import Project from "../models/projectModel.js";
import User from "../models/userModel.js";
import { isClientUser, normalizeIds } from "../utils/accessControl.js";
import { publishToUsers } from "../utils/realtime.js";
import { normalizeAttachments } from "../utils/uploads.js";
import {
  isNonEmptyString,
  isValidObjectId,
  normalizeObjectIds,
  sendValidationError,
} from "../utils/validation.js";

const userSelect = "name title role systemRole email isActive skills capacity";

// В списке бесед и в уведомлении показываем не пустую строку, а что именно
// прислали: одним файлом — его имя, несколькими — их количество.
const describeAttachments = (attachments = []) => {
  if (!attachments.length) return "";
  if (attachments.length === 1) return `Файл: ${attachments[0].name}`;

  return `Файлов: ${attachments.length}`;
};

const toId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const uniqueIds = (values = []) => [...new Set(values.map(toId).filter(Boolean))];

const canAccessConversation = (conversation, userId) =>
  conversation?.participants?.some((participant) => toId(participant) === userId);

const ensureConversationAccess = async (conversationId, userId) => {
  if (!isValidObjectId(conversationId)) {
    return { error: "Некорректный идентификатор беседы" };
  }

  const conversation = await Conversation.findById(conversationId).populate(
    "participants",
    userSelect
  );

  if (!conversation) {
    return { status: 404, message: "Беседа не найдена" };
  }

  if (!canAccessConversation(conversation, userId)) {
    return { status: 403, message: "Недостаточно прав для этого действия" };
  }

  return { conversation };
};

// Одно непрочитанное уведомление на беседу: иначе активная переписка
// забивает колокольчик десятком одинаковых записей.
const notifyConversationParticipants = async ({ conversation, senderId, text }) => {
  const recipients = (conversation.participants || [])
    .map(toId)
    .filter((id) => id && id !== senderId);

  if (!recipients.length) return;

  const sender = await User.findById(senderId).select("name");
  const preview = text.length > 80 ? `${text.slice(0, 80)}...` : text;

  await Promise.all(
    recipients.map(async (recipientId) => {
      const existing = await Notice.findOne({
        conversation: conversation._id,
        team: recipientId,
        isRead: { $nin: [recipientId] },
      });

      if (existing) {
        existing.text = `${sender?.name || "Сообщение"}: ${preview}`;
        existing.createdAt = new Date();
        await existing.save();
      } else {
        await Notice.create({
          team: [recipientId],
          conversation: conversation._id,
          notiType: "message",
          text: `${sender?.name || "Сообщение"}: ${preview}`,
        });
      }

      // Сигнал нужен и при обновлении записи: иначе второе и последующие
      // сообщения в ту же беседу не меняют колокольчик до перезагрузки.
      publishToUsers([recipientId], { type: "notification:new" });
    })
  );
};

// Прочтение беседы гасит и сами сообщения, и её уведомление в колокольчике.
// Событие рассылаем читателю: у него счётчик непрочитанного живёт в другом
// запросе, который сам по себе о прочтении не узнает.
const markConversationSeen = async (conversationId, userId) => {
  await Promise.all([
    Message.updateMany(
      { conversation: conversationId, readBy: { $ne: userId } },
      { $addToSet: { readBy: userId } }
    ),
    Notice.updateMany(
      {
        conversation: conversationId,
        team: userId,
        isRead: { $nin: [userId] },
      },
      { $push: { isRead: userId } }
    ),
  ]);

  publishToUsers([userId], { type: "notification:read" });
};

const getConversationContacts = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const query = {
    _id: { $ne: req.user.userId },
    isActive: true,
  };

  // Клиенту не нужен справочник всех сотрудников компании с их почтой:
  // он общается только с командой своих проектов.
  if (isClientUser(req.user)) {
    const projects = await Project.find({ clients: req.user.userId }).select(
      "owner manager members"
    );
    const allowedIds = normalizeIds(
      projects.flatMap((project) => [project.owner, project.manager, project.members])
    ).filter((id) => id !== req.user.userId);

    query._id = { $in: allowedIds, $ne: req.user.userId };
  }

  if (search) {
    const text = search.toString().trim();
    const regex = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ name: regex }, { email: regex }, { title: regex }, { role: regex }];
  }

  const contacts = await User.find(query)
    .select(userSelect)
    .sort({ name: 1 })
    .limit(50);

  res.status(200).json({ status: true, contacts });
});

const getConversations = asyncHandler(async (req, res) => {
  const userId = req.user.userId;
  const objectUserId = new mongoose.Types.ObjectId(userId);
  const conversations = await Conversation.find({ participants: userId })
    .populate("participants", userSelect)
    .sort({ updatedAt: -1 });
  const unreadRows = await Message.aggregate([
    {
      $match: {
        conversation: { $in: conversations.map((item) => item._id) },
        sender: { $ne: objectUserId },
        readBy: { $ne: objectUserId },
      },
    },
    { $group: { _id: "$conversation", total: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(
    unreadRows.map((row) => [row._id.toString(), row.total])
  );

  res.status(200).json({
    status: true,
    conversations: conversations.map((conversation) => ({
      ...conversation.toObject(),
      unreadCount: unreadMap.get(conversation._id.toString()) || 0,
    })),
  });
});

const createConversation = asyncHandler(async (req, res) => {
  const { message, participantIds = [], title = "" } = req.body;
  const participantResult = normalizeObjectIds(participantIds, "participantIds");

  if (participantResult.error) {
    return sendValidationError(res, participantResult.error);
  }

  const participants = uniqueIds([req.user.userId, ...participantResult.ids]);

  if (participants.length < 2) {
    return sendValidationError(res, "Выберите хотя бы одного получателя");
  }

  const existingUsers = await User.find({
    _id: { $in: participants },
    isActive: true,
  }).select("_id");

  if (existingUsers.length !== participants.length) {
    return sendValidationError(res, "Все участники должны быть активными пользователями");
  }

  const type = participants.length === 2 ? "direct" : "group";
  let conversation = null;

  if (type === "direct") {
    conversation = await Conversation.findOne({
      participants: { $all: participants, $size: 2 },
      type: "direct",
    });
  }

  const isNewConversation = !conversation;

  if (isNewConversation) {
    conversation = await Conversation.create({
      createdBy: req.user.userId,
      participants,
      title: title?.toString?.().trim() || "",
      type,
    });

    // Беседу заводят и без первого сообщения. Без этого сигнала она
    // появлялась у собеседника только после перезагрузки страницы.
    publishToUsers(participants, {
      type: "conversation:created",
      conversationId: conversation._id.toString(),
    });
  }

  if (isNonEmptyString(message)) {
    const createdMessage = await Message.create({
      conversation: conversation._id,
      readBy: [req.user.userId],
      sender: req.user.userId,
      text: message.trim(),
    });

    conversation.lastMessage = {
      createdAt: createdMessage.createdAt,
      sender: req.user.userId,
      text: createdMessage.text,
    };
    await conversation.save();

    // Первое сообщение беседы — такое же сообщение, как и все остальные:
    // без этого собеседник узнавал о нём только зайдя в чат сам.
    await notifyConversationParticipants({
      conversation,
      senderId: req.user.userId,
      text: createdMessage.text,
    });

    publishToUsers(conversation.participants, {
      type: "conversation:message",
      conversationId: conversation._id.toString(),
    });
  }

  const populated = await Conversation.findById(conversation._id).populate(
    "participants",
    userSelect
  );

  res.status(201).json({
    status: true,
    conversation: populated,
  });
});

const getMessages = asyncHandler(async (req, res) => {
  const access = await ensureConversationAccess(req.params.id, req.user.userId);

  if (access.error) {
    return sendValidationError(res, access.error);
  }

  if (!access.conversation) {
    return res.status(access.status).json({ status: false, message: access.message });
  }

  // Уведомление здесь намеренно не гасим: список сообщений перезапрашивается
  // и в фоне, по сокет-событию, когда человек на вкладку даже не смотрит.
  // О прочтении сообщает сам клиент через PUT /:id/read.

  // Берем последние 200 сообщений и возвращаем их в хронологическом порядке:
  // сортировка по возрастанию с limit отдавала бы самые старые.
  const messages = (
    await Message.find({ conversation: access.conversation._id })
      .populate("sender", userSelect)
      .sort({ createdAt: -1 })
      .limit(200)
  ).reverse();

  res.status(200).json({
    status: true,
    conversation: access.conversation,
    messages,
  });
});

const sendMessage = asyncHandler(async (req, res) => {
  const access = await ensureConversationAccess(req.params.id, req.user.userId);

  if (access.error) {
    return sendValidationError(res, access.error);
  }

  if (!access.conversation) {
    return res.status(access.status).json({ status: false, message: access.message });
  }

  const attachmentsResult = normalizeAttachments(req.body.attachments);

  if (attachmentsResult.error) {
    return sendValidationError(res, attachmentsResult.error);
  }

  const text = isNonEmptyString(req.body.text) ? req.body.text.trim() : "";
  const attachments = attachmentsResult.attachments;

  // Пустое сообщение отправить нельзя, но одних файлов достаточно.
  if (!text && !attachments.length) {
    return sendValidationError(res, "Введите текст сообщения или приложите файл");
  }

  const message = await Message.create({
    conversation: access.conversation._id,
    readBy: [req.user.userId],
    sender: req.user.userId,
    text,
    attachments,
  });

  const preview = text || describeAttachments(attachments);

  access.conversation.lastMessage = {
    createdAt: message.createdAt,
    sender: req.user.userId,
    text: preview,
  };
  await access.conversation.save();

  await notifyConversationParticipants({
    conversation: access.conversation,
    senderId: req.user.userId,
    text: preview,
  });

  const populated = await Message.findById(message._id).populate("sender", userSelect);

  publishToUsers(access.conversation.participants, {
    type: "conversation:message",
    conversationId: access.conversation._id.toString(),
  });

  res.status(201).json({
    status: true,
    message: populated,
  });
});

const markConversationRead = asyncHandler(async (req, res) => {
  const access = await ensureConversationAccess(req.params.id, req.user.userId);

  if (access.error) {
    return sendValidationError(res, access.error);
  }

  if (!access.conversation) {
    return res.status(access.status).json({ status: false, message: access.message });
  }

  await markConversationSeen(access.conversation._id, req.user.userId);

  res.status(200).json({ status: true, message: "Беседа отмечена как прочитанная" });
});

export {
  createConversation,
  getConversationContacts,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
};
