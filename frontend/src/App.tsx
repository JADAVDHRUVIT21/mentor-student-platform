import AppRouter from "./routes/AppRouter";

import AppQueryProvider from "./providers/AppQueryProvider";

import "./App.css";

function App() {
  return (
    <AppQueryProvider>
      <AppRouter />
    </AppQueryProvider>
  );
}

export default App;