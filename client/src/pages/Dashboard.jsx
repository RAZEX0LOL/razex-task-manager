import clsx from "clsx";
import moment from "moment";
import {useEffect} from "react";
import {FaFolderOpen, FaNewspaper} from "react-icons/fa";
import {FaArrowsToDot} from "react-icons/fa6";
import {LuClipboardEdit} from "react-icons/lu";
import {
  MdAdminPanelSettings,
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdKeyboardDoubleArrowUp,
  MdOutlineRateReview,
  MdWarningAmber,
} from "react-icons/md";
import {Link} from "react-router-dom";
import {Chart, Loading, UserInfo} from "../components";
import {useGetDasboardStatsQuery} from "../redux/slices/api/taskApiSlice";
import {BGS, canViewTeamReports, getInitials, PRIOTITYSTYELS, TASK_TYPE} from "../utils";
import {useSelector} from "react-redux";

const Card = ({ label, count, bg, icon }) => {
  return (
    <div className='w-full h-32 bg-surface p-5 shadow-md rounded-md flex items-center justify-between'>
      <div className='h-full flex flex-1 flex-col justify-center gap-1'>
        <p className='text-sm text-content-muted'>{label}</p>
        <span className='text-3xl font-semibold text-content'>{count}</span>
      </div>
      <div
        className={clsx(
          "w-10 h-10 rounded-full flex items-center justify-center text-white",
          bg
        )}
      >
        {icon}
      </div>
    </div>
  );
};

const REVIEW_LABELS = {
  "not requested": "Не запрошена",
  pending: "На приемке",
  approved: "Принято",
  "changes requested": "Доработки",
};

const REVIEW_STYLES = {
  "not requested": "bg-gray-100 text-content-secondary",
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  "changes requested": "bg-rose-100 text-rose-700",
};

const AnalyticsPanel = ({ analytics }) => {
  const review = analytics?.clientReview || {};

  return (
    <div className='grid grid-cols-1 xl:grid-cols-[1fr_0.8fr] gap-5 my-8'>
      <section className='bg-surface rounded-md p-5 shadow-sm'>
        <div className='flex items-center justify-between gap-3 mb-4'>
          <h4 className='text-xl text-content font-bold'>Операционная сводка</h4>
          <span className='text-sm text-content-secondary'>
            Готовность {analytics?.completionRate || 0}%
          </span>
        </div>

        <div className='grid grid-cols-1 md:grid-cols-3 gap-3'>
          <div className='rounded bg-surface-muted p-4'>
            <p className='text-sm text-content-secondary'>Открытые задачи</p>
            <p className='text-2xl font-semibold text-content mt-2'>
              {analytics?.openTasks || 0}
            </p>
          </div>
          <div className='rounded bg-surface-muted p-4'>
            <p className='text-sm text-content-secondary'>Срок в 7 дней</p>
            <p className='text-2xl font-semibold text-content mt-2'>
              {analytics?.dueSoonTasks || 0}
            </p>
          </div>
          <div className='rounded bg-surface-muted p-4'>
            <p className='text-sm text-content-secondary'>Просрочено</p>
            <p className='text-2xl font-semibold text-rose-300 mt-2'>
              {analytics?.overdueTasks || 0}
            </p>
          </div>
        </div>
      </section>

      <section className='bg-surface rounded-md p-5 shadow-sm'>
        <h4 className='text-xl text-content font-bold mb-4'>
          Клиентская приемка
        </h4>
        <div className='flex flex-wrap gap-2'>
          {Object.entries(REVIEW_LABELS).map(([status, label]) => (
            <span
              key={status}
              className={clsx(
                "rounded-full px-3 py-1 text-sm font-semibold",
                REVIEW_STYLES[status]
              )}
            >
              {label}: {review[status] || 0}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
};

const Dashboard = () => {
  const { data, isLoading } = useGetDasboardStatsQuery();
  const { user } = useSelector((state) => state.auth);
  const canSeeUsers = canViewTeamReports(user);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }, []);

  const totals = data?.tasks || [];

  if (isLoading)
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );

  const stats = [
    {
      _id: "1",
      label: "ВСЕГО ЗАДАЧ",
      total: data?.totalTasks || 0,
      icon: <FaNewspaper />,
      bg: "bg-[#1d4ed8]",
    },
    {
      _id: "2",
      label: "ВЫПОЛНЕННЫХ ЗАДАЧ",
      total: totals["completed"] || 0,
      icon: <MdAdminPanelSettings />,
      bg: "bg-[#0f766e]",
    },
    {
      _id: "3",
      label: "ЗАДАЧ В ПРОЦЕССЕ ",
      total: totals["in progress"] || 0,
      icon: <LuClipboardEdit />,
      bg: "bg-[#f59e0b]",
    },
    {
      _id: "4",
      label: "К ВЫПОЛНЕНИЮ",
      total: totals["todo"] || 0,
      icon: <FaArrowsToDot />,
      bg: "bg-[#be185d]",
    },
    {
      _id: "5",
      label: "АКТИВНЫХ ПРОЕКТОВ",
      total: data?.activeProjects || 0,
      icon: <FaFolderOpen />,
      bg: "bg-[#2563eb]",
    },
    {
      _id: "6",
      label: "НА ПРИЕМКЕ",
      total: data?.analytics?.clientReview?.pending || 0,
      icon: <MdOutlineRateReview />,
      bg: "bg-[#d97706]",
    },
    {
      _id: "7",
      label: "ДОРАБОТКИ",
      total: data?.analytics?.clientReview?.["changes requested"] || 0,
      icon: <MdWarningAmber />,
      bg: "bg-[#be123c]",
    },
    {
      _id: "8",
      label: "ПРОСРОЧЕНО",
      total: data?.analytics?.overdueTasks || 0,
      icon: <MdWarningAmber />,
      bg: "bg-[#991b1b]",
    },
  ];

  return (
    <div className='h-full py-4'>
      <>
        {/* Свежая установка: вместо нулей на графиках объясняем первые шаги. */}
        {!data?.totalTasks && !data?.activeProjects && (
          <div className='mb-6 rounded-md border border-blue-700/40 bg-surface p-6'>
            <h3 className='text-lg font-semibold text-content'>
              Добро пожаловать. С чего начать
            </h3>
            <ol className='mt-3 flex flex-col gap-2 text-sm text-content-secondary'>
              <li>1. Создайте проект — он объединит задачи, команду и клиента.</li>
              <li>2. Добавьте сотрудников и укажите их навыки и емкость.</li>
              <li>3. Заведите первые задачи: система подскажет исполнителя.</li>
            </ol>
            <div className='mt-4 flex flex-wrap gap-2'>
              <Link
                className='rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500'
                to='/projects'
              >
                Создать проект
              </Link>
              {canSeeUsers && (
                <Link
                  className='rounded-md bg-surface-muted px-4 py-2 text-sm font-semibold text-content-secondary hover:bg-surface-raised'
                  to='/team'
                >
                  Добавить сотрудников
                </Link>
              )}
            </div>
          </div>
        )}

        <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5'>
          {stats?.map(({ icon, bg, label, total }, index) => (
            <Card key={index} icon={icon} bg={bg} label={label} count={total} />
          ))}
        </div>

        <AnalyticsPanel analytics={data?.analytics} />

        <div className='w-full bg-surface my-8 p-4 rounded shadow-sm'>
          <h4 className='text-xl text-content font-bold mb-2'>
            График по приоритету
          </h4>
          <Chart data={data?.graphData} />
        </div>
        <div className='w-full flex flex-col md:flex-row gap-4 2xl:gap-10 py-8'>
          {/* RECENT AUTHORS */}
          {data && <TaskTable tasks={data?.last10Task} />}
          {/* RECENT USERS */}
          {data && canSeeUsers && <UserTable users={data?.users} />}
        </div>
      </>
    </div>
  );
};

const UserTable = ({ users }) => {
  const TableHeader = () => (
    <thead className='border-b border-line'>
      <tr className='text-content text-left'>
        <th className='py-2'>Имя</th>
        <th className='py-2'>Статус</th>
        <th className='py-2'>Создано:</th>
      </tr>
    </thead>
  );

  const TableRow = ({ user }) => (
    <tr className='border-b border-line text-content hover:bg-surface-muted'>
      <td className='py-2'>
        <div className='flex items-center gap-3'>
          <div className='w-9 h-9 rounded-full text-white flex items-center justify-center text-sm bg-violet-700'>
            <span className='text-center'>{getInitials(user?.name)}</span>
          </div>
          <div>
            <p> {user.name}</p>
            <span className='text-xs text-content'>{user?.role}</span>
          </div>
        </div>
      </td>

      <td>
        <p
          className={clsx(
            "w-fit px-3 py-1 rounded-full text-sm",
            user?.isActive ? "bg-blue-200 text-content" : "bg-yellow-100 text-content"
          )}
        >
          {user?.isActive ? "Активен" : "Не активен"}
        </p>
      </td>
      <td className='py-2 text-sm'>{moment(user?.createdAt).fromNow()}</td>
    </tr>
  );

  return (
    <div className='w-full md:w-1/3 bg-surface h-fit px-2 md:px-6 py-4 shadow-md rounded'>
      <table className='w-full mb-5'>
        <TableHeader />
        <tbody>
          {users?.map((user, index) => (
            <TableRow key={index + user?._id} user={user} />
          ))}
        </tbody>
      </table>
    </div>
  );
};

const TaskTable = ({ tasks }) => {
  const { user } = useSelector((state) => state.auth);
  const canSeeUsers = canViewTeamReports(user);

  const ICONS = {
    high: <MdKeyboardDoubleArrowUp />,
    medium: <MdKeyboardArrowUp />,
    low: <MdKeyboardArrowDown />,
  };

  const TableHeader = () => (
    <thead className='border-b border-line'>
      <tr className='text-content text-left'>
        <th className='py-2'>Название задачи</th>
        <th className='py-2'>Приоритет</th>
        <th className='py-2'>Приемка</th>
        <th className='py-2'>Команда</th>
        <th className='py-2 hidden md:block'>Создано:</th>
      </tr>
    </thead>
  );

  const TableRow = ({ task }) => {
    const reviewStatus = task?.clientReview?.status || "not requested";

    return (
      <tr className='border-b border-line text-content-secondary hover:bg-surface-muted'>
        <td className='py-2'>
          <div className='flex items-center gap-2'>
            <div
              className={clsx("w-4 h-4 rounded-full", TASK_TYPE[task.stage])}
            />
            <p className='text-base text-content'>
              {task?.title}
            </p>
          </div>
        </td>
        <td className='py-2'>
          <div className={"flex gap-1 items-center"}>
            <span className={clsx("text-lg", PRIOTITYSTYELS[task?.priority])}>
              {ICONS[task?.priority]}
            </span>
            <span className='capitalize'>{task?.priority}</span>
          </div>
        </td>

        <td className='py-2'>
          <span
            className={clsx(
              "w-fit px-3 py-1 rounded-full text-xs font-semibold",
              REVIEW_STYLES[reviewStatus]
            )}
          >
            {REVIEW_LABELS[reviewStatus] || reviewStatus}
          </span>
        </td>

        <td className='py-2'>
          <div className='flex'>
            {task?.team.map((m, index) => (
              <div
                key={index}
                className={clsx(
                  "w-7 h-7 rounded-full text-white flex items-center justify-center text-sm -mr-1",
                  BGS[index % BGS?.length]
                )}
              >
                <UserInfo user={m} />
              </div>
            ))}
          </div>
        </td>

        <td className='py-2 hidden md:block'>
          <span className='text-base text-content'>
            {moment(task?.createdAt).fromNow()}
          </span>
        </td>
      </tr>
    );
  };

  return (
    <>
      <div
        className={clsx(
          "w-full bg-surface  px-2 md:px-4 pt-4 pb-4 shadow-md rounded",
          canSeeUsers ? "md:w-2/3" : ""
        )}
      >
        <table className='w-full'>
          <TableHeader />
          <tbody className=''>
            {tasks.map((task, id) => (
              <TableRow key={task?._id + id} task={task} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default Dashboard;
