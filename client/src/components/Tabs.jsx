import {Tab} from "@headlessui/react";

function classNames(...classes) {
  return classes.filter(Boolean).join(" ");
}

export default function Tabs({ tabs, selected, setSelected, children }) {
  return (
    <div className='w-full px-1 sm:px-0'>
      <Tab.Group selectedIndex={selected} onChange={setSelected}>
        <Tab.List className='ui-segment' aria-label='Представление'>
          {tabs.map((tab) => (
            <Tab
              key={tab.title}
              className={({ selected }) =>
                classNames(
                  "ui-segment-button focus-visible:ring-2 focus-visible:ring-brand",

                  selected
                    ? "bg-surface text-content shadow-sm"
                    : "text-content-secondary hover:bg-surface-muted hover:text-content"
                )
              }
            >
              {tab.icon}
              <span>{tab.title}</span>
            </Tab>
          ))}
        </Tab.List>
        <Tab.Panels className='w-full mt-2'>{children}</Tab.Panels>
      </Tab.Group>
    </div>
  );
}
