import "./style.css";
import {
  getInitialAuthState,
  signIn,
  signOut,
  signUp,
  subscribeToAuthChanges,
  type AuthState,
} from "./lib/auth";
import { createGameSave, listGameSaves, type GameSave } from "./lib/saves";
import { isSupabaseConfigured } from "./lib/supabase";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Не найден корневой элемент #app.");

let authState: AuthState = { session: null, user: null };
let mode: "sign-in" | "sign-up" = "sign-in";
let saves: GameSave[] = [];
let busy = false;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char] ?? char;
  });
}

function render(): void {
  if (!app) return;

  const user = authState.user;
  app.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="./" aria-label="Strategy of the Times home">
          <span class="brand-mark">ST</span>
          <span>STRATEGY <b>OF THE TIMES</b></span>
        </a>
        <span class="build-tag">WEB FOUNDATION / 0.1.0</span>
      </header>

      <section class="hero">
        <div class="eyebrow">GLOBAL GRAND STRATEGY</div>
        <h1>История ещё<br /><em>не написана.</em></h1>
        <p class="intro">Браузерная глобальная стратегия. Сейчас закладываем основу аккаунтов и облачных сохранений; интерактивная карта будет следующим игровым модулем.</p>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">PLAYER ACCOUNT</div>
            <h2>${user ? "Профиль игрока" : mode === "sign-in" ? "Вход в игру" : "Создать аккаунт"}</h2>
          </div>
          <span class="status-dot ${isSupabaseConfigured ? "online" : "offline"}"></span>
        </div>

        ${!isSupabaseConfigured ? `
          <div class="notice warning">
            <strong>Supabase ещё не подключён.</strong>
            <span>Скопируй .env.example в .env.local и добавь URL проекта и publishable key. Секретный service_role ключ сюда добавлять нельзя.</span>
          </div>
        ` : ""}

        ${user ? `
          <div class="account-row">
            <div>
              <span class="muted">Вы вошли как</span>
              <strong>${escapeHtml(user.email ?? user.id)}</strong>
            </div>
            <button class="button button-quiet" id="sign-out" ${busy ? "disabled" : ""}>Выйти</button>
          </div>
          <div class="save-tools">
            <div>
              <div class="eyebrow">CLOUD SAVES</div>
              <h3>Сохранения партии</h3>
            </div>
            <button class="button button-primary" id="create-save" ${busy ? "disabled" : ""}>Создать тестовое сохранение</button>
          </div>
          ${saves.length ? `
            <ul class="save-list">
              ${saves.map((save) => `
                <li>
                  <div><strong>${escapeHtml(save.name)}</strong><small>Схема v${save.schema_version} · ${new Date(save.updated_at).toLocaleString("ru-RU")}</small></div>
                  <button class="delete-save" data-save-id="${escapeHtml(save.id)}" aria-label="Удалить сохранение">×</button>
                </li>
              `).join("")}
            </ul>
          ` : '<p class="muted empty">Облачных сохранений пока нет.</p>'}
        ` : `
          <form id="auth-form" class="auth-form">
            <label for="email">Электронная почта</label>
            <input id="email" name="email" type="email" autocomplete="email" placeholder="player@example.com" required />
            <label for="password">Пароль</label>
            <input id="password" name="password" type="password" autocomplete="${mode === "sign-in" ? "current-password" : "new-password"}" minlength="8" placeholder="Минимум 8 символов" required />
            <button class="button button-primary submit-button" type="submit" ${busy || !isSupabaseConfigured ? "disabled" : ""}>
              ${busy ? "Подождите…" : mode === "sign-in" ? "Войти" : "Зарегистрироваться"}
            </button>
          </form>
          <button class="mode-switch" id="switch-mode" ${busy ? "disabled" : ""}>
            ${mode === "sign-in" ? "Нет аккаунта? Создать" : "Уже есть аккаунт? Войти"}
          </button>
        `}

        <p id="feedback" class="feedback" role="status" aria-live="polite"></p>
      </section>

      <footer>
        <span>STRATEGY OF THE TIMES</span>
        <span>EARLY DEVELOPMENT BUILD</span>
      </footer>
    </main>
  `;

  app.querySelector<HTMLFormElement>("#auth-form")?.addEventListener("submit", onAuthSubmit);
  app.querySelector<HTMLButtonElement>("#switch-mode")?.addEventListener("click", () => {
    mode = mode === "sign-in" ? "sign-up" : "sign-in";
    render();
  });
  app.querySelector<HTMLButtonElement>("#sign-out")?.addEventListener("click", onSignOut);
  app.querySelector<HTMLButtonElement>("#create-save")?.addEventListener("click", onCreateSave);
  app.querySelectorAll<HTMLButtonElement>("[data-save-id]").forEach((button) => {
    button.addEventListener("click", () => onDeleteSave(button.dataset.saveId ?? ""));
  });
}

function showFeedback(message: string, isError = false): void {
  const feedback = app?.querySelector<HTMLParagraphElement>("#feedback");
  if (!feedback) return;
  feedback.textContent = message;
  feedback.className = `feedback ${isError ? "error" : "success"}`;
}

async function withBusy<T>(action: () => Promise<T>): Promise<T | undefined> {
  if (busy) return undefined;
  busy = true;
  render();
  try {
    return await action();
  } finally {
    busy = false;
    render();
  }
}

async function onAuthSubmit(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const formData = new FormData(form);
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  try {
    const confirmationRequired = await withBusy(async () => {
      if (mode === "sign-in") {
        await signIn(email, password);
        return false;
      }
      return signUp(email, password);
    });
    if (confirmationRequired) showFeedback("Проверь почту и перейди по ссылке подтверждения.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Ошибка авторизации.", true);
  }
}

async function onSignOut(): Promise<void> {
  try {
    await withBusy(signOut);
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Не удалось выйти.", true);
  }
}

async function refreshSaves(): Promise<void> {
  if (!authState.user) {
    saves = [];
    return;
  }
  saves = await listGameSaves(authState.user.id);
}

async function onCreateSave(): Promise<void> {
  if (!authState.user) return;
  try {
    await withBusy(async () => {
      await createGameSave(authState.user!.id, "Тестовое сохранение", {
        game: "strategy-of-the-times",
        schemaVersion: 1,
        createdFrom: "browser-foundation",
      });
      await refreshSaves();
    });
    showFeedback("Тестовое сохранение создано.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Не удалось создать сохранение.", true);
  }
}

async function onDeleteSave(saveId: string): Promise<void> {
  if (!authState.user || !saveId) return;
  try {
    await withBusy(async () => {
      const { deleteGameSave } = await import("./lib/saves");
      await deleteGameSave(authState.user!.id, saveId);
      await refreshSaves();
    });
    showFeedback("Сохранение удалено.");
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : "Не удалось удалить сохранение.", true);
  }
}

async function bootstrap(): Promise<void> {
  render();

  const unsubscribe = subscribeToAuthChanges((nextState) => {
    authState = nextState;
    // Leave the auth callback before issuing Data API requests.
    void Promise.resolve()
      .then(refreshSaves)
      .then(render)
      .catch((error: unknown) => {
        console.error("Не удалось загрузить сохранения:", error);
        render();
      });
  });

  try {
    authState = await getInitialAuthState();
    await refreshSaves();
  } catch (error) {
    console.error("Ошибка инициализации Supabase:", error);
    showFeedback(error instanceof Error ? error.message : "Ошибка подключения.", true);
  }
  render();

  window.addEventListener("beforeunload", unsubscribe, { once: true });
}

void bootstrap();
