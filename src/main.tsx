import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { configError, DATA_LOADED } from './data/config';
import { markWeakDevice } from './lib/device';
import { prepareTelegramLaunch } from './lib/telegram';
import { dropOldDemoDb } from './services/db';
import './index.css';

markWeakDevice();

const root = createRoot(document.getElementById('root')!);

if (!DATA_LOADED) {
  // Без data.js нет каталога офферов и уровней карьеры — показываем понятную подсказку вместо пустого экрана
  root.render(
    <div className="mx-auto flex min-h-screen max-w-[430px] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-xl font-extrabold">Не найден файл data.js</p>
      <p className="text-sm text-muted">
        Положите data.js в ту же папку, что и index.html, и обновите страницу. Если вы правили data.js, проверьте, что в нём нет синтаксической ошибки
        (например, пропущенной запятой или кавычки).
      </p>
    </div>,
  );
} else if (configError()) {
  root.render(
    <div className="mx-auto flex min-h-screen max-w-[430px] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-xl font-extrabold">Ошибка в data.js</p>
      <p className="text-sm text-muted">{configError()}</p>
    </div>,
  );
} else {
  dropOldDemoDb();
  prepareTelegramLaunch().then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
}
