import express from "express";
import {
  createConversation,
  getConversationContacts,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
} from "../controllers/conversationController.js";
import { protectRoute } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/contacts", protectRoute, getConversationContacts);
router.route("/").get(protectRoute, getConversations).post(protectRoute, createConversation);
router.get("/:id/messages", protectRoute, getMessages);
router.post("/:id/messages", protectRoute, sendMessage);
router.put("/:id/read", protectRoute, markConversationRead);

export default router;
