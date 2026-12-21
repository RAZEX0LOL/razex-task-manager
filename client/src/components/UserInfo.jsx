import {Popover, Transition} from "@headlessui/react";
import {Fragment} from "react";
import {getInitials} from "../utils";

export default function UserInfo({ user }) {
  return (
    <div className='h-full w-full'>
      <Popover className='relative h-full w-full'>
        {() => (
          <>
            <Popover.Button
              className='inline-flex h-full w-full items-center justify-center rounded-full text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand'
              aria-label={`Профиль: ${user?.name || "Сотрудник"}`}
              title={user?.name}
            >
              <span className='whitespace-nowrap text-center'>{getInitials(user?.name)}</span>
            </Popover.Button>
            <Transition
              as={Fragment}
              enter='transition ease-out duration-200'
              enterFrom='opacity-0 translate-y-1'
              enterTo='opacity-100 translate-y-0'
              leave='transition ease-in duration-150'
              leaveFrom='opacity-100 translate-y-0'
              leaveTo='opacity-0 translate-y-1'
            >
              <Popover.Panel className='fixed inset-x-4 top-20 z-30 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-72'>
                <div className='flex items-center gap-3 rounded-lg border border-line bg-surface p-4 shadow-panel'>
                  <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm text-brand'>
                    <span className='text-center font-bold'>
                      {getInitials(user?.name)}
                    </span>
                  </div>
                  <div className='flex min-w-0 flex-col gap-y-1'>
                    <p className='text-sm font-semibold text-content'>{user?.name}</p>
                    <span className='text-sm text-content-muted'>
                      {user?.title}
                    </span>
                    <span className='text-sm text-teal-600 dark:text-teal-300'>
                      {user?.email}
                    </span>
                  </div>
                </div>
              </Popover.Panel>
            </Transition>
          </>
        )}
      </Popover>
    </div>
  );
}
