import {Dialog} from "@headlessui/react";
import {useState} from "react";
import {useForm} from "react-hook-form";
import {useDispatch, useSelector} from "react-redux";
import {toast} from "sonner";
import {useRegisterMutation} from "../redux/slices/api/authApiSlice";
import {useUpdateUserMutation} from "../redux/slices/api/userApiSlice";
import {setCredentials} from "../redux/slices/authSlice";
import {Button, Loading, ModalWrapper, SelectList, Textbox} from "./";

const SYSTEM_ROLES = ["employee", "manager", "client", "admin"];

const AddUser = ({ open, setOpen, userData }) => {
  let defaultValues = {
    ...(userData ?? {}),
    capacity: userData?.capacity || 5,
    skillsText: (userData?.skills || [])
      .map((skill) => skill.name || skill)
      .filter(Boolean)
      .join(", "),
  };
  const { user } = useSelector((state) => state.auth);
  const [systemRole, setSystemRole] = useState(
    userData?.systemRole || (userData?.isAdmin ? "admin" : "employee")
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues });

  const dispatch = useDispatch();

  const [addNewUser, { isLoading }] = useRegisterMutation();
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();

  const handleOnSubmit = async (data) => {
    const skills = data.skillsText
      ?.split(",")
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
    const payload = {
      ...data,
      capacity: Number(data.capacity) || 5,
      skills,
    };
    delete payload.skillsText;

    try {
      if (userData) {
        const res = await updateUser({ ...payload, systemRole }).unwrap();
        toast.success(res?.message);
        if (userData?._id === user?._id) {
          dispatch(setCredentials({ ...res?.user }));
        }
      } else {
        await addNewUser({
          ...payload,
          password: data?.password,
          systemRole,
        }).unwrap();
        toast.success("Новый пользователь успешно добавлен");
      }

      setTimeout(() => {
        setOpen(false);
      }, 1500);
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  return (
    <>
      <ModalWrapper open={open} setOpen={setOpen}>
        <form onSubmit={handleSubmit(handleOnSubmit)} className=''>
          <Dialog.Title
            as='h2'
            className='text-base font-bold leading-6 text-content mb-4'
          >
            {userData ? "ОБНОВИТЬ ПРОФИЛЬ" : "ДОБАВИТЬ НОВОГО ПОЛЬЗОВАТЕЛЯ"}
          </Dialog.Title>
          <div className='mt-2 flex flex-col gap-6'>
            <Textbox
              placeholder='Введите имя'
              type='text'
              name='name'
              label='Имя'
              className='w-full rounded'
              register={register("name", {
                required: "Имя обязательно!",
              })}
              error={errors.name ? errors.name.message : ""}
            />
            <Textbox
              placeholder='Введите специальность'
              type='text'
              name='title'
              label='Специальность'
              className='w-full rounded'
              register={register("title", {
                required: "Специальность обязательна!",
              })}
              error={errors.title ? errors.title.message : ""}
            />
            <Textbox
              placeholder='Введите email'
              type='email'
              name='email'
              label='Email'
              className='w-full rounded'
              register={register("email", {
                required: "Email обязателен!",
              })}
              error={errors.email ? errors.email.message : ""}
            />

            <Textbox
              placeholder='Введите роль'
              type='text'
              name='role'
              label='Роль'
              className='w-full rounded'
              register={register("role", {
                required: "Роль обязательна!",
              })}
              error={errors.role ? errors.role.message : ""}
            />
            <Textbox
              placeholder='React, Node.js, QA, Docker'
              type='text'
              name='skillsText'
              label='Навыки'
              className='w-full rounded'
              register={register("skillsText")}
              error={errors.skillsText ? errors.skillsText.message : ""}
            />
            <Textbox
              placeholder='5'
              type='number'
              name='capacity'
              label='Рабочая емкость задач'
              className='w-full rounded'
              register={register("capacity", {
                min: {
                  value: 1,
                  message: "Минимум 1 задача",
                },
                max: {
                  value: 20,
                  message: "Максимум 20 задач",
                },
              })}
              error={errors.capacity ? errors.capacity.message : ""}
            />
            <SelectList
              label='Права в системе'
              lists={SYSTEM_ROLES}
              selected={systemRole}
              setSelected={setSystemRole}
            />
            {!userData && (
              <Textbox
                placeholder='Введите пароль'
                type='password'
                name='password'
                label='Пароль'
                className='w-full rounded'
                register={register("password", {
                  required: "Пароль обязателен!",
                  minLength: {
                    value: 6,
                    message: "Пароль должен содержать минимум 6 символов",
                  },
                })}
                error={errors.password ? errors.password.message : ""}
              />
            )}
          </div>

          {isLoading || isUpdating ? (
            <div className='py-5'>
              <Loading />
            </div>
          ) : (
            <div className='py-3 mt-4 sm:flex sm:flex-row-reverse'>
              <Button
                type='submit'
                className='bg-blue-600 px-8 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto'
                label="Подтвердить"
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
    </>
  );
};

export default AddUser;
