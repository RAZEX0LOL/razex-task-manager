import {createApi, fetchBaseQuery} from "@reduxjs/toolkit/query/react";

const API_URL = import.meta.env.VITE_API_URL || "/api";

const baseQuery = fetchBaseQuery({ baseUrl: API_URL });

export const apiSlice = createApi({
  baseQuery,
  tagTypes: [],
  endpoints: () => ({}),
});
