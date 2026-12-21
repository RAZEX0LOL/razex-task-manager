import {Menu, Transition} from "@headlessui/react";
import {Fragment, useState} from "react";
import {FaUser, FaUserLock} from "react-icons/fa";
import {IoLogOutOutline} from "react-icons/io5";
import {useDispatch, useSelector} from "react-redux";
import {useNavigate} from "react-router-dom";
import {toast} from "sonner";
import {useLogoutMutation} from "../redux/slices/api/authApiSlice";
import {logout} from "../redux/slices/authSlice";
import {getInitials} from "../utils";
import ChangePassword from "./ChangePassword";

const UserAvatar = () => {
  const [openPassword, setOpenPassword] = useState(false);
  const { user } = useSelector((state) => state.auth);
  const [logoutUser] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const logoutHandler = async () => {
    try {
      await logoutUser().unwrap();
      dispatch(logout());

      navigate("/log-in");
    } catch {
      toast.error("Что-то пошло не так. Попробуйте еще раз.");
    }
  };

  return (
      <>
        <div>
          <Menu as='div' className='relative inline-block text-left'>
            <div>
              <Menu.Button aria-label='Меню пользователя' title={user?.name} className='flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface-raised text-content transition hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand'>
              <span className='text-sm font-semibold'>
                {getInitials(user?.name)}
              </span>
              </Menu.Button>
            </div>

            <Transition
                as={Fragment}
                enter='transition ease-out duration-100'
                enterFrom='transform opacity-0 scale-95'
                enterTo='transform opacity-100 scale-100'
                leave='transition ease-in duration-75'
                leaveFrom='transform opacity-100 scale-100'
                leaveTo='transform opacity-0 scale-95'
            >
              <Menu.Items className='absolute right-0 mt-2 w-64 origin-top-right overflow-hidden rounded-lg border border-line bg-surface shadow-2xl focus:outline-none'>
                <div className='border-b border-line px-4 py-3'>
                  <p className='truncate text-sm font-semibold text-content'>{user?.name}</p>
                  <p className='truncate text-xs text-content-muted'>{user?.email}</p>
                </div>
                <div className='p-2'>
                  <Menu.Item>
                    {({ active }) => (
                        <button
                            onClick={() => navigate("/profile")}
                            className={`group flex w-full items-center rounded-md px-3 py-2 text-sm font-medium ${
                              active ? "bg-surface-muted text-content" : "text-content-secondary"
                            }`}
                        >
                          <FaUser className='mr-2' aria-hidden='true' />
                          Профиль
                        </button>
                    )}
                  </Menu.Item>

                  <Menu.Item>
                    {({ active }) => (
                        <button
                            onClick={() => setOpenPassword(true)}
                            className={`group flex w-full items-center rounded-md px-3 py-2 text-sm font-medium ${
                              active ? "bg-surface-muted text-content" : "text-content-secondary"
                            }`}
                        >
                          <FaUserLock className='mr-2' aria-hidden='true' />
                          Сменить пароль
                        </button>
                    )}
                  </Menu.Item>

                  <Menu.Item>
                    {({ active }) => (
                        <button
                            onClick={logoutHandler}
                            className={`group flex w-full items-center rounded-md px-3 py-2 text-sm font-medium ${
                              active ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "text-rose-600"
                            }`}
                        >
                          <IoLogOutOutline className='mr-2' aria-hidden='true' />
                          Выйти
                        </button>
                    )}
                  </Menu.Item>
                </div>
              </Menu.Items>
            </Transition>
          </Menu>
        </div>

        <ChangePassword open={openPassword} setOpen={setOpenPassword} />
      </>
  );
};

export default UserAvatar;
