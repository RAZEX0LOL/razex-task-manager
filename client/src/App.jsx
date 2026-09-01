import {Transition} from "@headlessui/react";
import {Fragment, Suspense, lazy, useRef} from "react";
import {IoMdClose} from "react-icons/io";
import {useDispatch, useSelector} from "react-redux";
import {Navigate, Outlet, Route, Routes, useLocation} from "react-router-dom";
import {Toaster} from "sonner";
import {AssistantWidget, ErrorBoundary, ForcePasswordChange, Navbar, Sidebar} from "./components";
import useRealtimeSync from "./hooks/useRealtimeSync";
import {setOpenSidebar} from "./redux/slices/authSlice";
import {canUseTrash, canViewTeamReports, isClient} from "./utils";

const ClientPortal = lazy(() => import("./pages/ClientPortal"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Login = lazy(() => import("./pages/Login"));
const Messages = lazy(() => import("./pages/Messages"));
const MyTasks = lazy(() => import("./pages/MyTasks"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Portfolio = lazy(() => import("./pages/Portfolio"));
const Profile = lazy(() => import("./pages/Profile"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const ProjectReport = lazy(() => import("./pages/ProjectReport"));
const Projects = lazy(() => import("./pages/Projects"));
const TaskDetail = lazy(() => import("./pages/TaskDetail"));
const Tasks = lazy(() => import("./pages/Tasks"));
const Trash = lazy(() => import("./pages/Trash"));
const Users = lazy(() => import("./pages/Users"));

const PageFallback = () => (
  <div className='w-full py-10 text-center text-content'>Загрузка...</div>
);

function Layout() {
  const { user } = useSelector((state) => state.auth);
  const location = useLocation();

  // Живые обновления задач, чата и уведомлений вместо периодического опроса.
  useRealtimeSync();

  return user ? (
    <div className='w-full h-screen flex flex-col md:flex-row'>
      <div className='w-1/5 h-screen bg-surface sticky top-0 hidden md:block'>
        <Sidebar />
      </div>

      <MobileSidebar />

      <div className='flex-1 overflow-y-auto'>
        <Navbar />

        <div className='p-4 2xl:px-10'>
          <Outlet />
        </div>
      </div>

      <AssistantWidget />

      {/* Перекрывает интерфейс, пока временный пароль не заменён. */}
      <ForcePasswordChange />
    </div>
  ) : (
    <Navigate to='/log-in' state={{ from: location }} replace />
  );
}

// Клиенту незачем стартовать с производственного дашборда.
const HomeRedirect = () => {
  const { user } = useSelector((state) => state.auth);

  // Исполнителю нужен личный список дел, руководителю - сводка по команде.
  const home = isClient(user)
    ? "/client"
    : canViewTeamReports(user)
      ? "/dashboard"
      : "/my-tasks";

  return <Navigate to={home} replace />;
};

const RequireAccess = ({ children, allowed }) => {
  const { user } = useSelector((state) => state.auth);

  if (!user) {
    return <Navigate to='/log-in' replace />;
  }

  if (!allowed(user)) {
    return <Navigate to='/dashboard' replace />;
  }

  return children;
};

const MobileSidebar = () => {
  const { isSidebarOpen } = useSelector((state) => state.auth);
  const mobileMenuRef = useRef(null);
  const dispatch = useDispatch();

  const closeSidebar = () => {
    dispatch(setOpenSidebar(false));
  };

  return (
    <>
      <Transition
        show={isSidebarOpen}
        as={Fragment}
        enter='transition-opacity duration-700'
        enterFrom='opacity-x-10'
        enterTo='opacity-x-100'
        leave='transition-opacity duration-700'
        leaveFrom='opacity-x-100'
        leaveTo='opacity-x-0'
      >
        {() => (
          <div
            ref={(node) => (mobileMenuRef.current = node)}
            className={`md:hidden w-full h-full bg-black/40 transition-transform duration-700 transform
             ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
            onClick={() => closeSidebar()}
          >
            <div className='bg-surface w-4/5 max-w-xs h-full overflow-y-auto'>
              <div className='w-full flex justify-end px-5 pt-5'>
                <button
                  onClick={() => closeSidebar()}
                  className='flex justify-end items-end'
                >
                  <IoMdClose size={25} />
                </button>
              </div>

              <div className='-mt-10'>
                <Sidebar />
              </div>
            </div>
          </div>
        )}
      </Transition>
    </>
  );
};

const App = () => {
  return (
    <main>
      <div className='w-full min-h-screen bg-canvas'>
        <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomeRedirect />} />
              <Route path='/dashboard' element={<Dashboard />} />
              <Route path='/client' element={<ClientPortal />} />
              <Route path='/my-tasks' element={<MyTasks />} />
              <Route path='/messages' element={<Messages />} />
              <Route path='/notifications' element={<Notifications />} />
              <Route
                path='/portfolio'
                element={
                  <RequireAccess allowed={canViewTeamReports}>
                    <Portfolio />
                  </RequireAccess>
                }
              />
              <Route path='/projects' element={<Projects />} />
              <Route path='/profile' element={<Profile />} />
              <Route path='/projects/:id' element={<ProjectDetail />} />
              <Route path='/projects/:id/report' element={<ProjectReport />} />
              <Route path='/tasks' element={<Tasks />} />
              <Route path='/completed/:status?' element={<Tasks />} />
              <Route path='/in-progress/:status?' element={<Tasks />} />
              <Route path='/todo/:status?' element={<Tasks />} />
              <Route
                path='/trashed'
                element={
                  <RequireAccess allowed={canUseTrash}>
                    <Trash />
                  </RequireAccess>
                }
              />
              <Route path='/task/:id' element={<TaskDetail />} />
              <Route
                path='/team'
                element={
                  <RequireAccess allowed={canViewTeamReports}>
                    <Users />
                  </RequireAccess>
                }
              />
              <Route
                path='/status'
                element={<Navigate to='/team?tab=workload' replace />}
              />
            </Route>

            <Route path='/log-in' element={<Login />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </div>

        <Toaster richColors position='top-center' />
    </main>
  );
};

export default App;
