import { apiSlice } from "../apiSlice";

export const meetingApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMeetings: builder.query({ query: () => "/meeting", providesTags: ["Meeting"] }),
    getMeeting: builder.query({ query: (id) => `/meeting/${id}`, providesTags: ["Meeting"] }),
    createMeeting: builder.mutation({ query: (body) => ({ url: "/meeting", method: "POST", body }), invalidatesTags: ["Meeting"] }),
    meetingAction: builder.mutation({ query: ({ id, action, ...body }) => ({ url: `/meeting/${id}/${action}`, method: "POST", body }), invalidatesTags: ["Meeting", "Task"] }),
    getTeamAnalytics: builder.query({ query: (params) => `/analytics/team?${new URLSearchParams(params)}`, providesTags: ["TeamAnalytics", "Task", "Project"] }),
    saveTeamGoals: builder.mutation({ query: ({ project, ...body }) => ({ url: `/analytics/team/${project}/goals`, method: "PUT", body }), invalidatesTags: ["TeamAnalytics"] }),
    analyzeTeam: builder.mutation({ query: (params) => ({ url: `/analytics/team/analyze?${new URLSearchParams(params)}`, method: "POST" }) }),
  }),
});
export const { useGetMeetingsQuery, useGetMeetingQuery, useCreateMeetingMutation, useMeetingActionMutation, useGetTeamAnalyticsQuery, useSaveTeamGoalsMutation, useAnalyzeTeamMutation } = meetingApiSlice;
