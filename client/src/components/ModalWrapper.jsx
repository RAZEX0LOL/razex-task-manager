import {Dialog, Transition} from "@headlessui/react";
import {Fragment, useRef} from "react";

const ModalWrapper = ({ open, setOpen, onClose, children, maxWidth = "sm:max-w-lg" }) => {
  const cancelButtonRef = useRef(null);
  const closeModal = () => {
    if (onClose) {
      onClose();
      return;
    }

    setOpen?.(false);
  };

  return (
    <Transition.Root show={open} as={Fragment}>
      <Dialog
        as='div'
        className='relative z-50 w-full'
        initialFocus={cancelButtonRef}
        onClose={closeModal}
      >
        <Transition.Child
          as={Fragment}
          enter='ease-out duration-300'
          enterFrom='opacity-0'
          enterTo='opacity-100'
          leave='ease-in duration-200'
          leaveFrom='opacity-100'
          leaveTo='opacity-0'
        >
          <div className='fixed inset-0 bg-black/35 transition-opacity' />
        </Transition.Child>

        <div className='fixed inset-0 z-10 w-screen overflow-y-auto'>
          {/* На телефоне окно во весь экран и прокручивается целиком:
              раньше длинная форма задачи просто не помещалась. */}
          <div className='flex min-h-full items-stretch justify-center text-center sm:items-center sm:p-4'>
            <Transition.Child
              as={Fragment}
              enter='ease-out duration-300'
              enterFrom='opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95'
              enterTo='opacity-100 translate-y-0 sm:scale-100'
              leave='ease-in duration-200'
              leaveFrom='opacity-100 translate-y-0 sm:scale-100'
              leaveTo='opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95'
            >
              <Dialog.Panel
                className={`relative w-full transform overflow-hidden border border-line bg-surface text-left shadow-2xl transition-all sm:my-8 sm:rounded-lg ${maxWidth}`}
              >
                <div className='max-h-[100dvh] overflow-y-auto px-4 pb-6 pt-5 sm:max-h-[85dvh] sm:p-6'>
                  {children}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
};

export default ModalWrapper;
