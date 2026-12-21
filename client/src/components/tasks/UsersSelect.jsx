import {Listbox, Transition} from "@headlessui/react";
import {Fragment, useEffect, useMemo, useState} from "react";
import {BsChevronExpand} from "react-icons/bs";
import {MdCheck} from "react-icons/md";
import {useGetTeamListsQuery} from "../../redux/slices/api/userApiSlice.js";
import {getInitials} from "../../utils/index.js";

export default function UserList({
  team,
  setTeam,
  label = "Назначить задачу:",
  autoSelectFirst = true,
}) {
  const { data: teamData, isLoading } = useGetTeamListsQuery({ search: "" });
  const [selectedUsers, setSelectedUsers] = useState([]);

  // Клиент не ведет задачи, отключенный аккаунт не сможет их взять -
  // сервер такие назначения все равно отклонит, не показываем их и здесь.
  const data = useMemo(
    () =>
      (teamData?.users || []).filter(
        (user) => user.isActive !== false && user.systemRole !== "client"
      ),
    [teamData]
  );

  const handleChange = (el) => {
    setSelectedUsers(el);
    setTeam(el.map((el) => el._id));
  };

  useEffect(() => {
    if (!team?.length) {
      data && setSelectedUsers(autoSelectFirst && data[0] ? [data[0]] : []);
    } else {
      const users = team
        .map((item) =>
          typeof item === "object"
            ? item
            : data?.find((user) => user._id === item)
        )
        .filter(Boolean);
      setSelectedUsers(users);
    }
  }, [autoSelectFirst, isLoading, data, team]);

  return (
    <div>
      <p className='text-sm font-medium text-content-secondary'>{label}</p>
      <Listbox
        value={selectedUsers}
        onChange={(el) => handleChange(el)}
        multiple
      >
        <div className='relative mt-1'>
          <Listbox.Button className='ui-select relative cursor-default pr-10 text-left'>
            <span className='block truncate'>
              {selectedUsers?.map((user) => user.name).join(", ")}
            </span>

            <span className='pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2'>
              <BsChevronExpand
                className='h-5 w-5 text-content-muted'
                aria-hidden='true'
              />
            </span>
          </Listbox.Button>
          <Transition
            as={Fragment}
            leave='transition ease-in duration-100'
            leaveFrom='opacity-100'
            leaveTo='opacity-0'
          >
            <Listbox.Options className='absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-line bg-surface py-1 text-base shadow-2xl focus:outline-none sm:text-sm'>
              {data?.map((user, userIdx) => (
                <Listbox.Option
                  key={userIdx}
                  className={({ active }) =>
                    `relative cursor-default select-none py-2 pl-10 pr-4 ${
                      active ? "bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-200" : "text-content"
                    }`
                  }
                  value={user}
                >
                  {({ selected }) => (
                    <>
                      <div
                        className={`flex items-center gap-2 truncate ${
                          selected ? "font-medium" : "font-normal"
                        }`}
                      >
                        <div
                          className={
                            "w-6 h-6 rounded-full text-white flex items-center justify-center bg-teal-600"
                          }
                        >
                          <span className='text-center text-[10px]'>
                            {getInitials(user.name)}
                          </span>
                        </div>
                        <span>{user.name}</span>
                      </div>
                      {selected ? (
                        <span className='absolute inset-y-0 left-0 flex items-center pl-3 text-teal-600'>
                          <MdCheck className='h-5 w-5' aria-hidden='true' />
                        </span>
                      ) : null}
                    </>
                  )}
                </Listbox.Option>
              ))}
            </Listbox.Options>
          </Transition>
        </div>
      </Listbox>
    </div>
  );
}
