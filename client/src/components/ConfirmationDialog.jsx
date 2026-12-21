import {Dialog} from "@headlessui/react";
import clsx from "clsx";
import {FaQuestion} from "react-icons/fa";
import Button from "./Button";
import ModalWrapper from "./ModalWrapper";

export default function ConfirmatioDialog({
  open,
  setOpen,
  msg,
  onClick = () => {},
  type = "delete",
  setMsg = () => {},
  setType = () => {},
}) {
  const closeDialog = () => {
    setType("delete");
    setMsg(null);
    setOpen(false);
  };

  return (
    <>
      <ModalWrapper open={open} setOpen={closeDialog}>
        <div className='flex w-full flex-col items-center justify-center gap-4 py-4'>
          <Dialog.Title as='h3'>
            <span
              className={clsx(
                "flex h-16 w-16 items-center justify-center rounded-lg",
                type === "restore" || type === "restoreAll"
                  ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"
                  : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
              )}
            >
              <FaQuestion size={34} />
            </span>
          </Dialog.Title>

          <p className='text-center text-content-muted'>
            {msg ?? "Вы уверены, что хотите удалить выбранную запись?"}
          </p>

          <div className='flex flex-col gap-3 bg-surface py-3 sm:flex-row-reverse'>
            <Button
              type='button'
              className={clsx(
                "px-8 text-white sm:w-auto",
                type === "restore" || type === "restoreAll"
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-rose-600 hover:bg-rose-500"
              )}
              onClick={onClick}
              label={
                type === "restore" || type === "restoreAll"
                  ? "Восстановить"
                  : "Удалить"
              }
            />

            <Button
              type='button'
              className='ui-button-secondary px-8 sm:w-auto'
              onClick={() => closeDialog()}
              label='Отмена'
            />
          </div>
        </div>
      </ModalWrapper>
    </>
  );
}

export function UserAction({ open, setOpen, onClick = () => {} }) {
  const closeDialog = () => {
    setOpen(false);
  };

  return (
    <>
      <ModalWrapper open={open} setOpen={closeDialog}>
        <div className='flex w-full flex-col items-center justify-center gap-4 py-4'>
          <Dialog.Title as='h3'>
            <span className='flex h-16 w-16 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300'>
              <FaQuestion size={34} />
            </span>
          </Dialog.Title>

          <p className='text-center text-content-muted'>
            {"Вы уверены, что хотите активировать или деактивировать этот аккаунт?"}
          </p>

          <div className='flex flex-col gap-3 bg-surface py-3 sm:flex-row-reverse'>
            <Button
              type='button'
              className='ui-button-primary px-8 sm:w-auto'
              onClick={onClick}
              label={"Да"}
            />

            <Button
              type='button'
              className='ui-button-secondary px-8 sm:w-auto'
              onClick={() => closeDialog()}
              label='Нет'
            />
          </div>
        </div>
      </ModalWrapper>
    </>
  );
}
