import {Listbox, Transition} from "@headlessui/react";
import {Fragment} from "react";
import {BsChevronExpand} from "react-icons/bs";
import {MdCheck} from "react-icons/md";
import { PRIORITY_LABELS, STAGE_LABELS, SYSTEM_ROLE_LABELS } from "../utils";

const displayValue = (value) => {
  const key = value?.toString().toLowerCase();
  return STAGE_LABELS[key] || PRIORITY_LABELS[key] || SYSTEM_ROLE_LABELS[key] || value;
};

const SelectList = ({ lists, selected, setSelected, label }) => {
  return (
    <div className='w-full'>
      {label && <p className='text-sm font-medium text-content-secondary'>{label}</p>}
      <Listbox value={selected} onChange={setSelected}>
        <div className='relative mt-1'>
          <Listbox.Button aria-label={label} className='ui-select relative cursor-default pr-10 text-left'>
            <span className='block truncate'>{displayValue(selected)}</span>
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
              {lists.map((list, index) => (
                <Listbox.Option
                  key={index}
                  className={({ active }) =>
                    `relative cursor-default select-none py-2 pl-10 pr-4 ${
                      active ? "bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-200" : "text-content"
                    }`
                  }
                  value={list}
                >
                  {({ selected }) => (
                    <>
                      <span
                        className={`block truncate ${
                          selected ? "font-medium" : "font-normal"
                        }`}
                      >
                        {displayValue(list)}
                      </span>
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
};
export default SelectList;
