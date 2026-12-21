const Loading = () => {
  return (
    <div className='flex w-full items-center justify-center py-6' role='status'>
      <div className='flex items-center gap-3 px-4 py-3'>
        <span className='h-4 w-4 animate-spin rounded-full border-2 border-teal-600 border-t-transparent' />
        <span className='text-sm font-medium text-content-secondary'>Загрузка</span>
      </div>
    </div>
  );
};

export default Loading;
