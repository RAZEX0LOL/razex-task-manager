import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { apiSlice } from "../redux/slices/apiSlice";
import {
  connectRealtime,
  disconnectRealtime,
  subscribeToRealtime,
} from "../utils/realtime";

// Событие приносит только сигнал, а данные подтягивает обычный запрос:
// так не нужно дублировать логику доступа в сокете.
const EVENT_TAGS = {
  "meeting:changed": ["Meeting"],
  "task:changed": ["Task", "Project"],
  "conversation:message": ["Conversation"],
  // Беседу могли завести без первого сообщения — её тоже нужно показать.
  "conversation:created": ["Conversation"],
  "notification:new": ["Notification"],
  // Беседу прочитали в другой вкладке — счётчик должен погаснуть и здесь.
  // Тег Conversation сюда добавлять нельзя: чтение беседы порождает это
  // событие, а оно перезапросило бы сообщения — и так по кругу.
  "notification:read": ["Notification"],
};

const useRealtimeSync = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!user) {
      disconnectRealtime();
      return undefined;
    }

    connectRealtime();

    const unsubscribe = subscribeToRealtime((event) => {
      const tags = EVENT_TAGS[event?.type];

      if (tags) dispatch(apiSlice.util.invalidateTags(tags));
    });

    // Вкладку могли надолго свернуть - при возврате догоняем состояние.
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        connectRealtime();
        dispatch(apiSlice.util.invalidateTags(["Task", "Conversation", "Notification", "Meeting"]));
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [dispatch, user]);
};

export default useRealtimeSync;
