export const ProofViewer = ({ src, onClose }: { src: string | null; onClose: () => void }) =>
  src ? (
    <button onClick={onClose} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-6" aria-label="Закрыть">
      <img src={src} alt="Скриншот предоплаты" className="max-h-full max-w-full rounded-2xl" />
    </button>
  ) : null;
