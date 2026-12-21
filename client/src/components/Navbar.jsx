import { useEffect, useState } from "react";
import { FiChevronRight, FiMenu, FiSearch } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { setOpenSidebar } from "../redux/slices/authSlice";
import { getCurrentSection } from "../utils/navigation";
import CommandMenu from "./CommandMenu";
import AssistantWidget from "./AssistantWidget";
import NotificationPanel from "./NotificationPanel";
import ThemeToggle from "./ThemeToggle";
import UserAvatar from "./UserAvatar";

const Navbar = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const section = getCurrentSection(location.pathname);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className='sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas px-4 sm:px-7'>
        <div className='flex min-w-0 items-center gap-2'>
          <button
            onClick={() => dispatch(setOpenSidebar(true))}
            className='ui-icon-button md:hidden'
            type='button'
            aria-label='Открыть меню'
          >
            <FiMenu size={20} />
          </button>
          <nav
            aria-label='Путь страницы'
            className='flex min-w-0 items-center gap-2 text-sm'
          >
            <span className='hidden text-content-muted lg:inline'>
              Рабочее пространство
            </span>
            <FiChevronRight
              className='hidden text-content-muted lg:block'
              size={14}
            />
            <Link to={section?.path || "/"} className='truncate font-medium'>
              {section?.label || "Обзор"}
            </Link>
            {section && location.pathname !== section.path && (
              <FiChevronRight className='text-content-muted' size={14} />
            )}
          </nav>
        </div>
        <div className='flex shrink-0 items-center gap-1 sm:gap-2'>
          <button
            onClick={() => setSearchOpen(true)}
            className='ui-icon-button sm:w-auto sm:gap-2 sm:px-3'
            type='button'
            title='Поиск'
            aria-label='Поиск по рабочему пространству'
          >
            <FiSearch size={17} />
            <span className='hidden text-sm sm:block'>Поиск</span>
          </button>
          <span className='mx-1 hidden h-5 border-l border-line sm:block' />
          <AssistantWidget />
          <ThemeToggle />
          <NotificationPanel />
          <UserAvatar />
        </div>
      </header>
      {searchOpen && <CommandMenu onClose={() => setSearchOpen(false)} />}
    </>
  );
};

export default Navbar;
