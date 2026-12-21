import { useState } from "react";
import { toast } from "sonner";
import { useWorkspaceActionMutation } from "../redux/slices/api/workspaceApiSlice";
export const today = () => new Date().toISOString().slice(0, 10);
export const dateValue = (value) => (value ? value.slice(0, 10) : "");
export const useAction = (id) => {
  const [mutation, { isLoading }] = useWorkspaceActionMutation();
  const [error, setError] = useState("");
  const run = async (path, body, method = "POST") => {
    setError("");
    try {
      const result = await mutation({ id, path, body, method }).unwrap();
      if (result.message) toast.success(result.message);
      return result;
    } catch (failure) {
      setError(failure?.data?.message || "Не удалось выполнить действие");
      return null;
    }
  };
  return { run, busy: isLoading, error };
};
