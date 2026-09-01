import {Dialog} from "@headlessui/react";
import {useState} from "react";
import {useForm} from "react-hook-form";
import {useSelector} from "react-redux";
import {toast} from "sonner";
import {
  useCreateProjectMutation,
  useUpdateProjectMutation,
} from "../redux/slices/api/projectApiSlice";
import {useGetTeamListsQuery} from "../redux/slices/api/userApiSlice";
import {canManageUsers, dateFormatter} from "../utils";
import Button from "./Button";
import Loading from "./Loading";
import ModalWrapper from "./ModalWrapper";
import SelectList from "./SelectList";
import Textbox from "./Textbox";
import UserList from "./tasks/UsersSelect";

const PROJECT_STATUSES = ["planning", "active", "on hold", "completed"];

const normalizeIds = (items) =>
  (Array.isArray(items) ? items : [])
    .map((item) => item?._id || item)
    .filter(Boolean);

const AddProject = ({ open, setOpen, project }) => {
  const defaultValues = {
    name: project?.name || "",
    code: project?.code || "",
    description: project?.description || "",
    budget: project?.budget || "",
    startDate: project?.startDate ? dateFormatter(project.startDate) : "",
    endDate: project?.endDate ? dateFormatter(project.endDate) : "",
  };

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues });

  const { user } = useSelector((state) => state.auth);
  const canAssignProjectManager = canManageUsers(user);
  const { data: teamData, isLoading: isUsersLoading } = useGetTeamListsQuery({
    search: "",
  });
  const users = teamData?.users || [];
  const managerOptions = users.filter(
    (item) => item?.isActive !== false && item?.systemRole !== "client"
  );
  const [status, setStatus] = useState(project?.status || "planning");
  const [manager, setManager] = useState(
    project?.manager?._id || project?.manager || ""
  );
  const [members, setMembers] = useState(project?.members || []);
  const [clients, setClients] = useState(project?.clients || []);
  const [createProject, { isLoading }] = useCreateProjectMutation();
  const [updateProject, { isLoading: isUpdating }] = useUpdateProjectMutation();

  const onSubmit = async (data) => {
    const payload = {
      ...data,
      budget: Number(data.budget) || 0,
      status,
      ...(canAssignProjectManager ? { manager: manager || undefined } : {}),
      members: normalizeIds(members),
      clients: normalizeIds(clients),
    };

    try {
      const res = project
        ? await updateProject({ ...payload, _id: project._id }).unwrap()
        : await createProject(payload).unwrap();

      toast.success(res?.message || "Проект сохранен");
      setOpen(false);
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось сохранить проект");
    }
  };

  return (
    <ModalWrapper open={open} setOpen={setOpen} maxWidth='sm:max-w-2xl'>
      <form onSubmit={handleSubmit(onSubmit)}>
        <Dialog.Title
          as='h2'
          className='text-base font-bold leading-6 text-content mb-4'
        >
          {project ? "ОБНОВИТЬ ПРОЕКТ" : "СОЗДАТЬ ПРОЕКТ"}
        </Dialog.Title>

        <div className='mt-2 flex flex-col gap-5'>
          <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
            <Textbox
              placeholder='Название проекта'
              type='text'
              name='name'
              label='Название'
              className='w-full rounded'
              register={register("name", {
                required: "Название проекта обязательно",
              })}
              error={errors.name ? errors.name.message : ""}
            />
            <Textbox
              placeholder='Код проекта'
              type='text'
              name='code'
              label='Код'
              className='w-full rounded'
              register={register("code")}
              error={errors.code ? errors.code.message : ""}
            />
          </div>

          <SelectList
            label='Статус проекта'
            lists={PROJECT_STATUSES}
            selected={status}
            setSelected={setStatus}
          />

          <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
            <Textbox
              placeholder='Дата старта'
              type='date'
              name='startDate'
              label='Дата старта'
              className='w-full rounded'
              register={register("startDate")}
              error={errors.startDate ? errors.startDate.message : ""}
            />
            <Textbox
              placeholder='Дата завершения'
              type='date'
              name='endDate'
              label='Дата завершения'
              className='w-full rounded'
              register={register("endDate")}
              error={errors.endDate ? errors.endDate.message : ""}
            />
          </div>

          <Textbox
            placeholder='Бюджет'
            type='number'
            name='budget'
            label='Бюджет'
            className='w-full rounded'
            register={register("budget", { min: 0 })}
            error={errors.budget ? errors.budget.message : ""}
          />

          {canAssignProjectManager ? (
            <div className='w-full'>
              <label
                htmlFor='project-manager'
                className='block text-sm font-medium text-content mb-2'
              >
                Руководитель проекта
              </label>
              <select
                id='project-manager'
                value={manager}
                onChange={(event) => setManager(event.target.value)}
                className='w-full h-11 rounded bg-surface-muted px-3 py-2 border border-line text-content outline-none text-sm focus:ring-2 ring-blue-300'
                disabled={isUsersLoading}
              >
                <option value=''>
                  {isUsersLoading ? "Загрузка команды" : "Текущий администратор"}
                </option>
                {managerOptions.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name} · {item.title || item.role || item.systemRole}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <UserList
            team={members}
            setTeam={setMembers}
            label='Команда проекта'
            autoSelectFirst={false}
          />

          <UserList
            team={clients}
            setTeam={setClients}
            label='Клиенты/наблюдатели'
            autoSelectFirst={false}
          />

          <div className='w-full'>
            <p className='text-content'>Описание</p>
            <textarea
              name='description'
              {...register("description")}
              className='w-full min-h-28 bg-transparent px-3 py-2 border border-line placeholder:text-content-muted text-content outline-none text-base focus:ring-2 ring-blue-300'
            />
          </div>
        </div>

        {isLoading || isUpdating ? (
          <div className='py-5'>
            <Loading />
          </div>
        ) : (
          <div className='py-3 mt-4 sm:flex sm:flex-row-reverse gap-4'>
            <Button
              type='submit'
              className='bg-blue-600 px-8 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto'
              label='Сохранить'
            />

            <Button
              type='button'
              className='bg-surface px-5 text-sm font-semibold text-content sm:w-auto'
              onClick={() => setOpen(false)}
              label='Отмена'
            />
          </div>
        )}
      </form>
    </ModalWrapper>
  );
};

export default AddProject;
