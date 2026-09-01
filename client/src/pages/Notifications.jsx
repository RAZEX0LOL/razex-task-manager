import clsx from "clsx";
import moment from "moment";
import { useState } from "react";
import { BiSolidMessageRounded } from "react-icons/bi";
import { HiBellAlert } from "react-icons/hi2";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loading, Title } from "../components";
import {
  useGetNotificationsQuery,
  useMarkNotiAsReadMutation,
} from "../redux/slices/api/userApiSlice";

const FILTERS = [
  { value: "unread", label: "Непрочитанные" },
  { value: "all", label: "Все" },
];

const Notifications = () => {
  const [filter, setFilter] = useState("unread");
  const [limit, setLimit] = useState(20);
  const { data, isLoading, refetch } = useGetNotificationsQuery({ filter, limit });
  const [markAsRead] = useMarkNotiAsReadMutation();

  const notifications = data?.notifications || [];

  const readOne = async (id) => {
    try {
      await markAsRead({ type: "one", id }).unwrap();
      refetch();
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось отметить уведомление");
    }
  };

  const readAll = async () => {
    try {
      await markAsRead({ type: "all", id: "" }).unwrap();
      toast.success("Все уведомления отмечены как прочитанные");
      refetch();
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось отметить уведомления");
    }
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='w-full'>
      <div className='mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
        <div>
          <Title title='Уведомления' />
          <p className='mt-2 text-sm text-content-muted'>
            Непрочитанных: {data?.unreadCount || 0}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          {FILTERS.map((item) => (
            <button
              className={clsx(
                "rounded-md px-4 py-2 text-sm font-semibold",
                filter === item.value
                  ? "bg-blue-600 text-white"
                  : "bg-surface text-content-secondary hover:bg-surface-raised"
              )}
              key={item.value}
              onClick={() => setFilter(item.value)}
              type='button'
            >
              {item.label}
            </button>
          ))}

          {(data?.unreadCount || 0) > 0 && (
            <button
              className='rounded-md bg-surface px-4 py-2 text-sm font-semibold text-content-secondary hover:bg-surface-raised'
              onClick={readAll}
              type='button'
            >
              Отметить все прочитанными
            </button>
          )}
        </div>
      </div>

      {notifications.length ? (
        <div className='flex flex-col gap-3'>
          {notifications.map((item) => {
            // Уведомление ведёт туда, где произошло событие.
            const target = item.conversation
              ? "/messages"
              : item.task
                ? `/task/${item.task._id}`
                : null;

            return (
              <article
                className={clsx(
                  "rounded-md border p-4",
                  item.isReadByMe
                    ? "border-line bg-surface opacity-70"
                    : "border-blue-700/50 bg-surface"
                )}
                key={item._id}
              >
                <div className='flex flex-col gap-3 md:flex-row md:items-start md:justify-between'>
                  <div className='flex gap-3'>
                    <span className='mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted'>
                      {item.notiType === "message" ? (
                        <BiSolidMessageRounded className='text-blue-400' />
                      ) : (
                        <HiBellAlert className='text-amber-400' />
                      )}
                    </span>

                    <div>
                      <p className='text-content'>{item.text}</p>
                      <p className='mt-1 text-xs text-content-muted'>
                        {moment(item.createdAt).fromNow()}
                        {item.task?.title ? ` · ${item.task.title}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className='flex shrink-0 gap-2'>
                    {target && (
                      <Link
                        className='rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500'
                        onClick={() => !item.isReadByMe && readOne(item._id)}
                        to={target}
                      >
                        Перейти
                      </Link>
                    )}

                    {!item.isReadByMe && (
                      <button
                        className='rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary hover:bg-surface-raised'
                        onClick={() => readOne(item._id)}
                        type='button'
                      >
                        Прочитано
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {data?.hasMore && (
            <button
              className='mt-2 self-center rounded-md bg-surface px-5 py-2 text-sm font-semibold text-content hover:bg-surface-raised'
              onClick={() => setLimit((value) => value + 20)}
              type='button'
            >
              Показать еще
            </button>
          )}
        </div>
      ) : (
        <div className='rounded-md bg-surface p-10 text-center text-content-muted'>
          {filter === "unread"
            ? "Непрочитанных уведомлений нет."
            : "Уведомлений пока нет."}
        </div>
      )}
    </div>
  );
};

export default Notifications;
