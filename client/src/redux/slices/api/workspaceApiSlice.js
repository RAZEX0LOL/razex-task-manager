import { apiSlice } from "../apiSlice";

export const workspaceApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getGovernance: builder.query({
      query: ({ id, baseline = "", protocol = "" }) => `/project/${id}/workspace/governance?${new URLSearchParams({ ...(baseline ? { baseline } : {}), ...(protocol ? { protocol } : {}) })}`,
      providesTags: ["Project", "Task", "User"],
    }),
    getWorkspaceDrafts: builder.query({
      query: (id) => `/project/${id}/workspace/drafts`,
      providesTags: ["Project"],
    }),
    getWorkspace: builder.query({
      query: (id) => `/project/${id}/workspace`,
      providesTags: ["Project", "Task", "User"],
    }),
    getWorkspaceDocument: builder.query({
      query: ({ id, documentId }) =>
        `/project/${id}/workspace/documents/${documentId}`,
      providesTags: ["Project"],
    }),
    getWorkspaceAI: builder.query({
      query: (id) => `/project/${id}/workspace/ai`,
      providesTags: ["Project"],
    }),
    workspaceAction: builder.mutation({
      query: ({ id, path, body, method = "POST" }) => ({
        url: `/project/${id}/workspace/${path}`,
        method,
        body,
      }),
      invalidatesTags: (result, error, { path }) =>
        error || ["analyze", "simulate"].includes(path)
          ? []
          : ["Project", "Task", "User", "Notification"],
    }),
  }),
});
export const {
  useGetGovernanceQuery,
  useGetWorkspaceDraftsQuery,
  useGetWorkspaceQuery,
  useGetWorkspaceDocumentQuery,
  useGetWorkspaceAIQuery,
  useWorkspaceActionMutation,
} = workspaceApiSlice;
