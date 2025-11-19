import React, { useState, useRef, useEffect } from 'react';
import GameEngine from './components/GameEngine';
import { ChatMessage } from './types';
import { generateBotTaunt } from './services/geminiService';

enum AppState {
  MENU,
  PLAYING,
  GAME_OVER
}

export default function App() {
  const [appState, setAppState] = useState<AppState>(AppState.MENU);
  const [playerName, setPlayerName] = useState('Survivor');
  const [gameStats, setGameStats] = useState({ kills: 0, rank: 0 });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const startGame = () => {
    setChatMessages([{ sender: 'System', text: 'Welcome to the arena! Survive at all costs.', isSystem: true }]);
    setAppState(AppState.PLAYING);
  };

  const handleGameOver = async (stats: { kills: number, rank: number }) => {
    setGameStats(stats);
    setAppState(AppState.GAME_OVER);
    
    // Generate a Gemini commentary for the game over screen
    if (stats.rank === 1) {
       addMessage({ sender: 'Gemini', text: await generateBotTaunt('win'), isSystem: true });
    } else {
       addMessage({ sender: 'KillerBot', text: await generateBotTaunt('death'), isSystem: false });
    }
  };

  const addMessage = (msg: ChatMessage) => {
    setChatMessages(prev => [...prev.slice(-19), msg]); // Keep last 20
  };

  // Auto scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-gray-900 font-sans select-none">
      
      {/* Game Layer */}
      {appState === AppState.PLAYING && (
        <GameEngine 
          playerName={playerName} 
          onGameOver={handleGameOver}
          onAddMessage={addMessage}
        />
      )}

      {/* Chat Overlay (Always Visible if Playing) */}
      {appState === AppState.PLAYING && (
        <div className="absolute top-4 left-4 w-80 max-h-64 flex flex-col gap-1 pointer-events-none">
          {chatMessages.map((msg, i) => (
             <div key={i} className={`p-1 px-2 rounded text-sm shadow-sm backdrop-blur-md ${msg.isSystem ? 'bg-blue-900/40 text-blue-200 italic' : 'bg-black/40 text-white'}`}>
                {!msg.isSystem && <span className="font-bold text-red-400 mr-1">{msg.sender}:</span>}
                {msg.text}
             </div>
          ))}
          <div ref={chatEndRef} />
        </div>
      )}

      {/* Menu Screen */}
      {appState === AppState.MENU && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]">
          <div className="bg-slate-800/80 p-8 rounded-2xl border border-slate-700 shadow-2xl backdrop-blur-xl max-w-md w-full text-center">
            <h1 className="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-2 tracking-tighter">REACT.IO</h1>
            <p className="text-slate-400 mb-8">Battle Royale Simulation</p>
            
            <div className="mb-6 text-left">
              <label className="block text-slate-300 text-sm font-bold mb-2">Username</label>
              <input 
                type="text" 
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full bg-slate-900 border border-slate-600 text-white rounded py-3 px-4 focus:outline-none focus:border-blue-500 transition-colors"
                placeholder="Enter name..."
                maxLength={12}
              />
            </div>

            <button 
              onClick={startGame}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold py-4 px-8 rounded-lg transform transition hover:scale-105 shadow-lg shadow-blue-900/20"
            >
              ENTER ARENA
            </button>
            
            <div className="mt-6 text-xs text-slate-500">
              WASD to Move • Click to Shoot • Survive
            </div>
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {appState === AppState.GAME_OVER && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm z-50 animate-in fade-in duration-300">
          <div className="bg-gray-900 p-10 rounded-3xl border-2 border-red-500/50 shadow-2xl text-center max-w-lg w-full relative overflow-hidden">
            {/* Background pulse effect */}
            <div className="absolute inset-0 bg-red-500/5 pointer-events-none"></div>
            
            <h2 className="text-5xl font-black text-white mb-2">
              {gameStats.rank === 1 ? <span className="text-yellow-400">VICTORY!</span> : <span className="text-red-500">ELIMINATED</span>}
            </h2>
            <p className="text-gray-400 text-lg mb-8">
              {gameStats.rank === 1 ? 'You are the champion.' : `Better luck next time.`}
            </p>

            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="bg-gray-800 p-4 rounded-xl">
                <div className="text-gray-500 text-xs uppercase font-bold">Rank</div>
                <div className="text-3xl text-white font-mono">#{gameStats.rank}</div>
              </div>
              <div className="bg-gray-800 p-4 rounded-xl">
                <div className="text-gray-500 text-xs uppercase font-bold">Kills</div>
                <div className="text-3xl text-white font-mono">{gameStats.kills}</div>
              </div>
            </div>

            {chatMessages.length > 0 && (
               <div className="mb-8 bg-black/40 p-4 rounded-lg border border-white/5 text-left">
                  <div className="text-xs text-gray-500 mb-1">Last Interaction:</div>
                  <div className="text-white italic">"{chatMessages[chatMessages.length-1].text}"</div>
                  <div className="text-xs text-gray-400 mt-1">- {chatMessages[chatMessages.length-1].sender}</div>
               </div>
            )}

            <button 
              onClick={() => setAppState(AppState.MENU)}
              className="w-full bg-white text-black hover:bg-gray-200 font-bold py-4 px-8 rounded-xl transition-colors"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      )}
    </div>
  );
}