import clsx from "clsx";
import {FaComments, FaFolderOpen, FaLayerGroup, FaTasks, FaTrashAlt, FaUser, FaUsers} from "react-icons/fa";
import {MdChecklist, MdDashboard, MdOutlineAddTask} from "react-icons/md";
import {useDispatch, useSelector} from "react-redux";
import {Link, useLocation} from "react-router-dom";
import {setOpenSidebar} from "../redux/slices/authSlice";
import {canUseTrash, canViewTeamReports, isClient} from "../utils";

const isStaff = (user) => !isClient(user);

const linkData = [
  // У клиента свой стартовый экран: приемка и статус его проектов.
  {
    label: "Мои проекты",
    link: "client",
    icon: <MdDashboard />,
    visible: isClient,
  },
  {
    label: "Мои задачи",
    link: "my-tasks",
    icon: <MdChecklist />,
    visible: isStaff,
  },
  {
    label: "Панель управления",
    link: "dashboard",
    icon: <MdDashboard />,
    visible: canViewTeamReports,
  },
  {
    label: "Все задачи",
    link: "tasks",
    icon: <FaTasks />,
    visible: isStaff,
  },
  {
    label: "Сообщения",
    link: "messages",
    icon: <FaComments />,
  },
  {
    label: "Проекты",
    link: "projects",
    icon: <FaFolderOpen />,
    visible: isStaff,
  },
  {
    label: "Профиль",
    link: "profile",
    icon: <FaUser />,
  },
  {
    label: "Портфель",
    link: "portfolio",
    icon: <FaLayerGroup />,
    visible: canViewTeamReports,
  },
  {
    label: "Команда",
    link: "team",
    icon: <FaUsers />,
    visible: canViewTeamReports,
  },
  {
    label: "Корзина",
    link: "trashed",
    icon: <FaTrashAlt />,
    visible: canUseTrash,
  },
];

const Sidebar = () => {
  const { user } = useSelector((state) => state.auth);

  const dispatch = useDispatch();
  const location = useLocation();
  const path = location.pathname.split("/")[1];
  const sidebarLinks = linkData.filter((link) => !link.visible || link.visible(user));

  const closeSidebar = () => {
    dispatch(setOpenSidebar(false));
  };

  const NavLink = ({ el }) => {
    return (
        <Link
            onClick={closeSidebar}
            to={el.link}
            className={clsx(
                "w-full lg:w-3/4 flex gap-2 px-3 py-2 rounded-full items-center text-content  text-base hover:bg-[#2564ed2d]",
                path === el.link.split("/")[0] ? "bg-blue-700 text-white" : ""
            )}
        >
          {el.icon}
          <span className='hover:text-[#2564ed]'>{el.label}</span>
        </Link>
    );
  };

  return (
      <div className='w-full h-full flex flex-col gap-6 p-5'>
        <h1 className='flex gap-1 items-center'>
          <p className='bg-blue-600 p-2 rounded-full'>
            <MdOutlineAddTask className='text-white text-2xl font-black' />
          </p>
          <span className='text-2xl font-bold text-content'>
          RAZELLO
        </span>
        </h1>

        <div className='flex-1 flex flex-col gap-y-5 py-8'>
          {sidebarLinks.map((link) => (
              <NavLink el={link} key={link.label} />
          ))}
        </div>

        {/*<div className=''>*/}
        {/*  <button className='w-full flex gap-2 p-2 items-center text-lg text-content'>*/}
        {/*    <MdSettings />*/}
        {/*    <span>Настройки</span>*/}
        {/*  </button>*/}
        {/*</div>*/}
      </div>
  );
};

export default Sidebar;
