import {TASKS_URL} from "../../../utils/contants";
import {apiSlice} from "../apiSlice";

export const postApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    createTask: builder.mutation({
      query: (data) => ({
        url: `${TASKS_URL}/create`,
        method: "POST",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    suggestTask: builder.mutation({
      query: ({ title, description, priority, project }) => ({
        url:`${TASKS_URL}/suggest`,
        method: "POST",
        body: { description, priority, project, title },
        credentials: "include",
      }),
    }),

    duplicateTask: builder.mutation({
      query: (id) => ({
        url: `${TASKS_URL}/duplicate/${id}`,
        method: "POST",
        body: {},
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    updateTask: builder.mutation({
      query: (data) => ({
        url: `${TASKS_URL}/update/${data._id}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    getAllTask: builder.query({
      query: ({
        strQuery = "",
        isTrashed = "",
        search = "",
        project = "",
        priority = "",
        assignee = "",
        due = "",
        review = "",
        limit = 50,
      }) => {
        // Пустые фильтры в строку запроса не попадают.
        const params = new URLSearchParams(
          Object.entries({
            stage: strQuery,
            isTrashed,
            search,
            project,
            priority,
            assignee,
            due,
            review,
            limit: String(limit),
          }).filter(([, value]) => value !== "" && value !== undefined)
        );

        return {
          url: `${TASKS_URL}?${params.toString()}`,
          method: "GET",
          credentials: "include",
        };
      },
      providesTags: ["Task"],
    }),

    getSingleTask: builder.query({
      query: (id) => ({
        url: `${TASKS_URL}/${id}`,
        method: "GET",
        credentials: "include",
      }),
    }),

    getSuggestionStats: builder.query({
      query: () => ({
        url: `${TASKS_URL}/suggestions/stats`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Task"],
    }),

    getTaskAudit: builder.query({
      query: (id) => ({
        url: `${TASKS_URL}/${id}/audit`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Task"],
    }),

    createSubTask: builder.mutation({
      query: ({ data, id }) => ({
        url: `${TASKS_URL}/create-subtask/${id}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task"],
    }),

    postTaskActivity: builder.mutation({
      query: ({ data, id }) => ({
        url: `${TASKS_URL}/activity/${id}`,
        method: "POST",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task"],
    }),

    updateTaskReview: builder.mutation({
      query: ({ id, data }) => ({
        url: `${TASKS_URL}/review/${id}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    trashTast: builder.mutation({
      query: ({ id }) => ({
        url: `${TASKS_URL}/${id}`,
        method: "PUT",
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    deleteRestoreTast: builder.mutation({
      query: ({ id, actionType }) => ({
        url: `${TASKS_URL}/delete-restore/${id}?actionType=${actionType}`,
        method: "DELETE",
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    getDasboardStats: builder.query({
      query: () => ({
        url: `${TASKS_URL}/dashboard`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Task", "Project"],
    }),

    changeTaskStage: builder.mutation({
      query: (data) => ({
        url: `${TASKS_URL}/change-stage/${data?.id}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),

    changeSubTaskStatus: builder.mutation({
      query: (data) => ({
        url: `${TASKS_URL}/change-status/${data?.id}/${data?.subId}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Task", "Project"],
    }),
  }),
});

export const {
  usePostTaskActivityMutation,
  useUpdateTaskReviewMutation,
  useCreateTaskMutation,
  useGetAllTaskQuery,
  useCreateSubTaskMutation,
  useTrashTastMutation,
  useDeleteRestoreTastMutation,
  useDuplicateTaskMutation,
  useUpdateTaskMutation,
  useGetSingleTaskQuery,
  useGetTaskAuditQuery,
  useGetSuggestionStatsQuery,
  useGetDasboardStatsQuery,
  useChangeTaskStageMutation,
  useChangeSubTaskStatusMutation,
  useSuggestTaskMutation,
} = postApiSlice;
