import React from "react";
import moment from "moment/moment";
import "moment/locale/ru";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import store from "./redux/store";
import { listenForModuleLoadErrors } from "./utils/appUpdate";
import { applyTheme, getInitialTheme } from "./utils/theme";

import "./index.css";

// До первого рендера, иначе видна вспышка светлой темы.
applyTheme(getInitialTheme());
moment.locale("ru");

// Вкладка, открытая до выката новой версии, сама подхватит свежую сборку.
listenForModuleLoadErrors();

ReactDOM.createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>
  </Provider>
);
