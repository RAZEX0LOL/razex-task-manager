import {CONVERSATIONS_URL} from "../../../utils/contants";
import {apiSlice} from "../apiSlice";

export const conversationApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    createConversation: builder.mutation({
      query: (data) => ({
        url: CONVERSATIONS_URL,
        method: "POST",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Conversation"],
    }),

    getConversationContacts: builder.query({
      query: (search = "") => ({
        url: `${CONVERSATIONS_URL}/contacts?search=${encodeURIComponent(search)}`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Conversation"],
    }),

    getConversations: builder.query({
      query: () => ({
        url: CONVERSATIONS_URL,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Conversation"],
    }),

    getConversationMessages: builder.query({
      query: (id) => ({
        url: `${CONVERSATIONS_URL}/${id}/messages`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Conversation"],
      // Сервер гасит уведомление беседы прямо в этом запросе, поэтому
      // колокольчик надо перечитать: сам он об этом не узнает.
      // Тот же сигнал приходит и по websocket — здесь страховка на случай,
      // когда соединение оборвалось.
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(apiSlice.util.invalidateTags(["Notification"]));
        } catch {
          // Ошибку показывает сам экран беседы.
        }
      },
    }),

    markConversationRead: builder.mutation({
      query: (id) => ({
        url: `${CONVERSATIONS_URL}/${id}/read`,
        method: "PUT",
        credentials: "include",
      }),
      invalidatesTags: ["Conversation", "Notification"],
    }),

    sendConversationMessage: builder.mutation({
      query: ({ id, text, attachments }) => ({
        url: `${CONVERSATIONS_URL}/${id}/messages`,
        method: "POST",
        body: { text, attachments },
        credentials: "include",
      }),
      invalidatesTags: ["Conversation"],
    }),
  }),
});

export const {
  useCreateConversationMutation,
  useGetConversationContactsQuery,
  useGetConversationMessagesQuery,
  useGetConversationsQuery,
  useMarkConversationReadMutation,
  useSendConversationMessageMutation,
} = conversationApiSlice;
