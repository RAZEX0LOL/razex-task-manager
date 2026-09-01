import {PROJECTS_URL} from "../../../utils/contants";
import {apiSlice} from "../apiSlice";

export const projectApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getProjects: builder.query({
      query: ({ status = "", search = "", includeArchived = false } = {}) => {
        const params = new URLSearchParams({
          status,
          search,
          includeArchived: String(includeArchived),
        });

        return {
          url: `${PROJECTS_URL}?${params.toString()}`,
          method: "GET",
          credentials: "include",
        };
      },
      providesTags: ["Project"],
    }),

    getProject: builder.query({
      query: (id) => ({
        url: `${PROJECTS_URL}/${id}`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Project"],
    }),

    getPortfolio: builder.query({
      query: () => ({
        url: `${PROJECTS_URL}/portfolio/summary`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Project"],
    }),

    getProjectAudit: builder.query({
      query: (id) => ({
        url: `${PROJECTS_URL}/${id}/audit`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Project"],
    }),

    getProjectRisks: builder.query({
      query: (id) => ({
        url: `${PROJECTS_URL}/${id}/risks`,
        method: "GET",
        credentials: "include",
      }),
      providesTags: ["Project", "Task"],
    }),

    analyzeProjectRisk: builder.mutation({
      query: (id) => ({
        url: `${PROJECTS_URL}/${id}/risk-analysis`,
        method: "POST",
        credentials: "include",
      }),
    }),

    createProject: builder.mutation({
      query: (data) => ({
        url: PROJECTS_URL,
        method: "POST",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Project"],
    }),

    updateProject: builder.mutation({
      query: (data) => ({
        url: `${PROJECTS_URL}/${data._id}`,
        method: "PUT",
        body: data,
        credentials: "include",
      }),
      invalidatesTags: ["Project"],
    }),

    archiveProject: builder.mutation({
      query: ({ id, isArchived = true }) => ({
        url: `${PROJECTS_URL}/${id}/archive`,
        method: "PUT",
        body: { isArchived },
        credentials: "include",
      }),
      invalidatesTags: ["Project"],
    }),

    updateProjectMilestones: builder.mutation({
      query: ({ id, milestones }) => ({
        url: `${PROJECTS_URL}/${id}/milestones`,
        method: "PUT",
        body: { milestones },
        credentials: "include",
      }),
      invalidatesTags: ["Project"],
    }),
  }),
});

export const {
  useAnalyzeProjectRiskMutation,
  useArchiveProjectMutation,
  useCreateProjectMutation,
  useGetPortfolioQuery,
  useGetProjectAuditQuery,
  useGetProjectQuery,
  useGetProjectRisksQuery,
  useGetProjectsQuery,
  useUpdateProjectMilestonesMutation,
  useUpdateProjectMutation,
} = projectApiSlice;
