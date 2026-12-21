import { Popover, Transition } from "@headlessui/react";
import { Fragment } from "react";
import { FiBell, FiCheck, FiMessageSquare } from "react-icons/fi";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  useGetNotificationsQuery,
  useMarkNotiAsReadMutation,
} from "../redux/slices/api/userApiSlice";
import { formatDate } from "../utils";

export default function NotificationPanel() {
  const { data, error, isLoading } = useGetNotificationsQuery();
  const [markAsRead, { isLoading: isMarking }] = useMarkNotiAsReadMutation();
  const notifications = data?.notifications || [];
  const unread = data?.unreadCount || 0;
  const read = async (type, id = "") => {
    try {
      await markAsRead({ type, id }).unwrap();
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось отметить уведомления");
    }
  };
  return (
    <Popover className='relative'>
      <Popover.Button
        className='ui-icon-button relative'
        aria-label='Уведомления'
        title='Уведомления'
      >
        <FiBell size={18} />
        {unread > 0 && (
          <span className='absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-medium text-white'>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Popover.Button>
      <Transition
        as={Fragment}
        enter='transition duration-150'
        enterFrom='opacity-0'
        enterTo='opacity-100'
        leave='transition duration-100'
        leaveFrom='opacity-100'
        leaveTo='opacity-0'
      >
        <Popover.Panel className='fixed left-4 right-4 top-16 z-30 overflow-hidden rounded-lg border border-line bg-surface shadow-panel sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-[360px]'>
          {({ close }) => (
            <>
              <div className='flex items-center justify-between gap-3 border-b border-line px-4 py-3'>
                <h2 className='text-sm font-semibold'>Уведомления</h2>
                {unread > 0 && (
                  <button
                    type='button'
                    disabled={isMarking}
                    className='ui-icon-button'
                    onClick={() => read("all")}
                    title='Прочитать все'
                    aria-label='Прочитать все'
                  >
                    <FiCheck />
                  </button>
                )}
              </div>
              <div className='max-h-[60dvh] overflow-y-auto'>
                {notifications.slice(0, 5).map((item) => (
                  <Link
                    key={item._id}
                    to={
                      item.conversation
                        ? "/messages"
                        : item.task?._id
                          ? "/task/" + item.task._id
                          : item.project
                            ? `/projects/${item.project}/workspace?tab=control&view=${item.projectSection === "reports" ? "reports" : "approvals"}`
                            : "/notifications"
                    }
                    onClick={() => {
                      read("one", item._id);
                      close();
                    }}
                    className='flex items-start gap-3 border-b border-line px-4 py-4 hover:bg-surface-muted'
                  >
                    <FiMessageSquare
                      className='mt-1 shrink-0 text-brand'
                      size={16}
                    />
                    <span className='min-w-0'>
                      <span className='line-clamp-3 text-sm leading-6'>
                        {item.text}
                      </span>
                      <span className='mt-1 block text-xs text-content-muted'>
                        {formatDate(item.createdAt)}
                      </span>
                    </span>
                  </Link>
                ))}
                {!notifications.length && (
                  <p className='px-4 py-8 text-center text-sm text-content-muted'>
                    {isLoading
                      ? "Загрузка…"
                      : error
                        ? "Не удалось загрузить уведомления"
                        : "Новых уведомлений нет"}
                  </p>
                )}
              </div>
              <Link
                to='/notifications'
                onClick={close}
                className='block border-t border-line px-4 py-3 text-center text-xs font-medium text-brand hover:bg-surface-muted'
              >
                Все уведомления
              </Link>
            </>
          )}
        </Popover.Panel>
      </Transition>
    </Popover>
  );
}
