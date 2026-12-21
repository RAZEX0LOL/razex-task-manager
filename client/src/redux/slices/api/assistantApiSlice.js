import {ASSISTANT_URL} from "../../../utils/contants";
import {apiSlice} from "../apiSlice";

export const assistantApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    askAssistant: builder.mutation({
      query: (request) => ({
        url: ASSISTANT_URL,
        method: "POST",
        body: typeof request === "string" ? { message: request } : request,
        credentials: "include",
      }),
    }),
  }),
});

export const { useAskAssistantMutation } = assistantApiSlice;
