import clsx from "clsx";
import { FiArrowUpRight, FiCheckSquare } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { setOpenSidebar } from "../redux/slices/authSlice";
import { getInitials, SYSTEM_ROLE_LABELS, normalizeSystemRole } from "../utils";
import { getCurrentSection, getNavigation } from "../utils/navigation";

const Sidebar = () => {
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const links = getNavigation(user);
  const currentSection = getCurrentSection(pathname);
  const close = () => dispatch(setOpenSidebar(false));

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <Link
        to='/'
        onClick={close}
        className='flex h-16 shrink-0 items-center gap-3 px-5'
      >
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-strong text-white'>
          <FiCheckSquare size={18} />
        </span>
        <span className='text-base font-semibold text-content'>
          Task Manager
        </span>
      </Link>
      <nav
        aria-label='Основная навигация'
        className='min-h-0 flex-1 overflow-y-auto px-3 py-3'
      >
        {["Работа", "Пространство", "Личное"].map((group) => {
          const items = links.filter((item) => item.group === group);
          if (!items.length) return null;
          return (
            <div key={group} className='mb-6'>
              <p className='mb-2 px-3 text-xs font-medium text-content-muted'>
                {group}
              </p>
              <div className='space-y-1'>
                {items.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    onClick={close}
                    aria-current={
                      currentSection?.path === path ? "page" : undefined
                    }
                    className={clsx(
                      "flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      currentSection?.path === path
                        ? "bg-brand-soft font-semibold text-brand"
                        : "text-content-secondary hover:bg-surface-raised/70 hover:text-content",
                    )}
                  >
                    <Icon size={17} />
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <Link
        to='/profile'
        onClick={close}
        className='m-3 mt-auto flex shrink-0 items-center gap-3 border-t border-line px-2 pb-2 pt-4 hover:text-brand'
      >
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-raised text-xs font-semibold'>
          {getInitials(user?.name)}
        </span>
        <span className='min-w-0 flex-1'>
          <span className='block truncate text-sm font-medium'>
            {user?.name}
          </span>
          <span className='block truncate text-xs text-content-muted'>
            {SYSTEM_ROLE_LABELS[normalizeSystemRole(user)]}
          </span>
        </span>
        <FiArrowUpRight size={14} />
      </Link>
    </div>
  );
};

export default Sidebar;
