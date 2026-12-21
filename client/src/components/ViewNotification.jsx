import ModalWrapper from "./ModalWrapper";
import {Dialog} from "@headlessui/react";
import Button from "./Button";
import {Link} from "react-router-dom";

const ViewNotification = ({ open, setOpen, el }) => {
  return (
    <>
      <ModalWrapper open={open} setOpen={setOpen}>
        <div className='flex w-full flex-col items-center justify-center gap-4 py-4'>
          <Dialog.Title as='h3' className='text-lg font-semibold text-content'>
            {el?.task?.title}
          </Dialog.Title>

          <p className='text-start text-content-muted'>{el?.text}</p>

          <div className='flex flex-wrap items-center justify-center gap-3'>
            {el?.task?._id && (
              <Link
                to={`/task/${el.task._id}`}
                onClick={() => setOpen(false)}
                className='ui-button ui-button-primary'
              >
                Открыть задачу
              </Link>
            )}

            <Button
              type='button'
              className='ui-button-secondary px-8 sm:w-auto'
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
