import {useEffect, useState} from "react";
import {MdOutlineSearch} from "react-icons/md";
import {useDispatch} from "react-redux";
import {setOpenSidebar} from "../redux/slices/authSlice";
import NotificationPanel from "./NotificationPanel";
import ThemeToggle from "./ThemeToggle";
import UserAvatar from "./UserAvatar";
import {useLocation, useNavigate, useSearchParams} from "react-router-dom";
import {updateURL} from "../utils";

// Страницы, которые реально читают ?search. На остальных строка поиска
// раньше висела для вида и ничего не фильтровала.
const SEARCHABLE_PATHS = [
  { prefix: "/tasks", placeholder: "Поиск: задача, проект, исполнитель..." },
  { prefix: "/completed", placeholder: "Поиск по выполненным..." },
  { prefix: "/in-progress", placeholder: "Поиск по задачам в работе..." },
  { prefix: "/todo", placeholder: "Поиск по задачам к выполнению..." },
  { prefix: "/trashed", placeholder: "Поиск по корзине..." },
  { prefix: "/team", placeholder: "Поиск по сотрудникам..." },
];

const Navbar = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(
    searchParams.get("search") || ""
  );
  const searchable = SEARCHABLE_PATHS.find((item) =>
    location.pathname.startsWith(item.prefix)
  );

  useEffect(() => {
    setSearchTerm(new URLSearchParams(location.search).get("search") || "");
  }, [location.search]);

  const handleSubmit = (e) => {
    e.preventDefault();
    updateURL({ searchTerm, navigate, location });
  };

  return (
    <div className='flex justify-between items-center bg-surface px-4 py-3 2xl:py-4 sticky z-10 top-0'>
      <div className='flex gap-4'>
        <div className=''>
          <button
            onClick={() => dispatch(setOpenSidebar(true))}
            className='text-2xl text-content block md:hidden'
          >
            ☰
          </button>
        </div>

        {searchable && (
          <form
            onSubmit={handleSubmit}
            className='w-40 sm:w-64 2xl:w-[400px] flex items-center py-2 px-3 gap-2 rounded-full bg-surface-raised'
          >
            <MdOutlineSearch className='text-content-muted text-xl' />

            <input
              onChange={(e) => setSearchTerm(e.target.value)}
              value={searchTerm}
              type='search'
              placeholder={searchable.placeholder}
              className='flex-1 outline-none bg-transparent placeholder:text-content-muted text-content'
            />
          </form>
        )}
      </div>

      <div className='flex gap-2 items-center'>
        <ThemeToggle />

        <NotificationPanel />

        <UserAvatar />
      </div>
    </div>
  );
};

export default Navbar;
