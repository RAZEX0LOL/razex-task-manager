import ModalWrapper from "./ModalWrapper";
import {Dialog} from "@headlessui/react";
import Button from "./Button";
import {Link} from "react-router-dom";

const ViewNotification = ({ open, setOpen, el }) => {
  return (
    <>
      <ModalWrapper open={open} setOpen={setOpen}>
        <div className='py-4 w-full flex flex-col gap-4 items-center justify-center'>
          <Dialog.Title as='h3' className='font-semibold text-lg'>
            {el?.task?.title}
          </Dialog.Title>

          <p className='text-start text-content-muted'>{el?.text}</p>

          <div className='flex flex-wrap items-center justify-center gap-3'>
            {el?.task?._id && (
              <Link
                to={`/task/${el.task._id}`}
                onClick={() => setOpen(false)}
                className='bg-blue-600 px-5 py-2 rounded text-sm font-semibold text-white'
              >
                Открыть задачу
              </Link>
            )}

            <Button
              type='button'
              className='bg-surface px-8 text-sm font-semibold text-content sm:w-auto border border-line'
              onClick={() => setOpen(false)}
              label='Ok'
            />
          </div>
        </div>
      </ModalWrapper>
    </>
  );
};

export default ViewNotification;
