import {ASSISTANT_URL} from "../../../utils/contants";
import {apiSlice} from "../apiSlice";

export const assistantApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    askAssistant: builder.mutation({
      query: (message) => ({
        url: ASSISTANT_URL,
        method: "POST",
        body: { message },
        credentials: "include",
      }),
    }),
  }),
});

export const { useAskAssistantMutation } = assistantApiSlice;
