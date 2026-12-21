import {Dialog, Transition} from "@headlessui/react";
import {Fragment, Suspense, lazy, useEffect, useRef} from "react";
import {IoMdClose} from "react-icons/io";
import {useDispatch, useSelector} from "react-redux";
import {Navigate, Outlet, Route, Routes, useLocation} from "react-router-dom";
import {Toaster} from "sonner";
import {ErrorBoundary, ForcePasswordChange, Navbar, Sidebar} from "./components";
import useRealtimeSync from "./hooks/useRealtimeSync";
import {setOpenSidebar} from "./redux/slices/authSlice";
import {canUseTrash, canViewTeamReports, isClient} from "./utils";

const ClientPortal = lazy(() => import("./pages/ClientPortal"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Login = lazy(() => import("./pages/Login"));
const Messages = lazy(() => import("./pages/Messages"));
const Meetings = lazy(() => import("./pages/Meetings"));
const TeamAnalytics = lazy(() => import("./pages/TeamAnalytics"));
const MyTasks = lazy(() => import("./pages/MyTasks"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Portfolio = lazy(() => import("./pages/Portfolio"));
const Profile = lazy(() => import("./pages/Profile"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const ProjectReport = lazy(() => import("./pages/ProjectReport"));
const ProjectWorkspace = lazy(() => import("./pages/ProjectWorkspace"));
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
  const contentRef = useRef(null);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Живые обновления задач, чата и уведомлений вместо периодического опроса.
  useRealtimeSync();

  return user ? (
    <div className='flex h-dvh w-full flex-col overflow-hidden bg-canvas text-content md:flex-row'>
      <a href='#page-content' className='ui-skip-link'>К содержимому</a>
      <div className='hidden h-full w-[232px] shrink-0 border-r border-line bg-surface-muted md:block'>
        <Sidebar />
      </div>

      <MobileSidebar />

      <div ref={contentRef} className='min-w-0 flex-1 overflow-y-auto'>
        <Navbar />

        <div id='page-content' tabIndex={-1} className='mx-auto w-full max-w-[1600px] px-4 pb-24 pt-6 outline-none sm:px-7 md:pb-10 lg:px-9'>
          <Suspense fallback={<PageFallback />}><Outlet /></Suspense>
        </div>
      </div>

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
  const dispatch = useDispatch();

  const closeSidebar = () => {
    dispatch(setOpenSidebar(false));
  };

  return (
    <>
      <Transition
        show={isSidebarOpen}
        as={Fragment}
        enter='transition-opacity duration-200'
        enterFrom='opacity-0'
        enterTo='opacity-100'
        leave='transition-opacity duration-150'
        leaveFrom='opacity-100'
        leaveTo='opacity-0'
      >
          <Dialog onClose={closeSidebar} className='relative z-40 md:hidden'>
            <div className='fixed inset-0 bg-black/35' aria-hidden='true' />
            <Dialog.Panel className='fixed inset-y-0 left-0 flex w-[min(300px,88vw)] flex-col border-r border-line bg-surface-muted shadow-2xl'>
              <Dialog.Title className='sr-only'>Навигация</Dialog.Title>
              <div className='absolute right-2 top-3'>
                <button
                  onClick={() => closeSidebar()}
                  className='ui-icon-button'
                  type='button'
                  aria-label='Закрыть меню'
                >
                  <IoMdClose size={22} />
                </button>
              </div>

              <div className='min-h-0 flex-1'>
                <Sidebar />
              </div>
            </Dialog.Panel>
          </Dialog>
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
              <Route path='/meetings' element={<Meetings />} />
              <Route path='/meetings/:id' element={<Meetings />} />
              <Route path='/team-analytics' element={<RequireAccess allowed={canViewTeamReports}><TeamAnalytics /></RequireAccess>} />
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
              <Route path='/projects/:id/workspace' element={<ProjectWorkspace />} />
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
