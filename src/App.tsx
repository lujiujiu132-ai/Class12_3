/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import Login from './components/Login';
import GameCanvas from './components/GameCanvas';

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  return (
    <div className="w-full h-screen bg-slate-950 overflow-hidden">
      {!isLoggedIn ? (
        <Login key="view-login" onLogin={() => setIsLoggedIn(true)} />
      ) : (
        <GameCanvas key="view-game" onBack={() => setIsLoggedIn(false)} />
      )}
    </div>
  );
}
