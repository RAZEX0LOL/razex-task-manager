import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import Notice from "../models/notis.js";
import { Requirement, Agreement } from "../models/governanceModel.js";
import { ChangeRequest } from "../models/workspaceModel.js";
import { normalizeIds } from "./accessControl.js";
import { publishToUsers } from "./realtime.js";

export const sendGovernanceReminders = async (now = new Date()) => {
  let sent = 0;
  for await (const project of Project.find({ isArchived: false }).cursor()) {
    const cutoff = new Date(now.getTime() - (project.slaDays || 7) * 86400000);
    const filter = {
      project: project._id,
      status: "pending",
      dueAt: { $lt: now },
    };
    const overdue =
      (await Requirement.exists(filter)) ||
      (await Agreement.exists(filter)) ||
      (await ChangeRequest.exists({
        project: project._id,
        status: "assessed",
        updatedAt: { $lt: cutoff },
      })) ||
      (await Task.exists({
        project: project._id,
        isTrashed: false,
        "clientReview.status": "pending",
        "clientReview.requestedAt": { $lt: cutoff },
      }));
    if (!overdue) continue;
    const clientIds = normalizeIds(project.clients);
    const team = clientIds.length
      ? clientIds
      : normalizeIds([project.owner, project.manager]);
    const sourceKey = `governance:${project._id}:${now.toISOString().slice(0, 10)}`;
    const result = await Notice.updateOne(
      { sourceKey },
      {
        $setOnInsert: {
          sourceKey,
          team,
          project: project._id,
          text: "Есть просроченные согласования проекта. Откройте центр согласований.",
          notiType: "alert",
        },
      },
      { upsert: true },
    );
    if (result.upsertedCount) {
      sent++;
      publishToUsers(team, { type: "notification:new" });
    }
  }
  return sent;
};
