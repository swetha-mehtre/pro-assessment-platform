import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Play, Terminal, CheckCircle, Loader2, ShieldAlert, Lock, Zap } from 'lucide-react';
import { useProctoring } from './hooks/useProctoring';

// --- Configuration ---
// If a key is present in .env, use RapidAPI. Otherwise, use the public free instance.
const RAPID_API_URL = "https://judge0-ce.p.rapidapi.com/submissions";
const RAPID_API_HOST = "judge0-ce.p.rapidapi.com";
const PUBLIC_API_URL = "https://ce.judge0.com/submissions";

const MAX_VIOLATIONS = 3;

const LANGUAGE_IDS = {
  python: 71, // Python 3.8.1
  c: 50,      // C (GCC 9.2.0)
  cpp: 54,    // C++ (GCC 9.2.0)
  java: 62,   // Java (OpenJDK 13.0.1)
  javascript: 63 // JavaScript (Node.js 12.14.0)
};

const DEFAULT_CODE = {
  python: `print("Hello from the Secure Sandbox!")\n# Write your code here...`,
  c: `#include <stdio.h>\n\nint main() {\n    printf("Hello C Language!\\n");\n    return 0;\n}`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello Sandbox!" << endl;\n    return 0;\n}`,
  java: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello Java!");\n    }\n}`,
  javascript: `console.log("Hello Node.js Environment!");`
};

// --- Helper Functions ---
const encodeBase64 = (str) => {
  try {
    return btoa(unescape(encodeURIComponent(str)));
  } catch (e) {
    return "";
  }
};

const decodeBase64 = (str) => {
  try {
    return decodeURIComponent(escape(atob(str)));
  } catch (e) {
    return str; // Fallback to raw string if not base64
  }
};

function App() {
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState(DEFAULT_CODE["python"]);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState("idle");

  // Proctoring State
  const [isTerminated, setIsTerminated] = useState(false);
  const [warningMsg, setWarningMsg] = useState("");
  const [showWarning, setShowWarning] = useState(false);

  // Environment Keys
  const judge0Key = import.meta.env.VITE_RAPIDAPI_KEY || "";

  // Proctoring Hook
  const handleViolation = useCallback((msg) => {
    if (isTerminated) return;
    setWarningMsg(msg);
    setShowWarning(true);

    // Play a harsh beep sound
    const audio = new Audio("https://actions.google.com/sounds/v1/alarms/beep_short.ogg");
    audio.play().catch(() => { }); // Ignore autoplay errors
  }, [isTerminated]);

  const { violations } = useProctoring(handleViolation);

  // Check for termination
  useEffect(() => {
    if (violations >= MAX_VIOLATIONS) {
      setIsTerminated(true);
      setShowWarning(false);
    }
  }, [violations]);

  // --- API Interaction ---
  const handleRun = async () => {
    setStatus("running");
    setOutput("");

    const sourceCode = encodeBase64(code);
    const langId = LANGUAGE_IDS[language];

    // Select API Endpoint based on Key availability
    const apiUrl = judge0Key ? RAPID_API_URL : PUBLIC_API_URL;
    const headers = { "content-type": "application/json" };

    if (judge0Key) {
      headers["X-RapidAPI-Key"] = judge0Key;
      headers["X-RapidAPI-Host"] = RAPID_API_HOST;
    }

    try {
      // 1. Submit Code
      const submitRes = await axios.post(
        `${apiUrl}?base64_encoded=true&fields=*`,
        {
          language_id: langId,
          source_code: sourceCode,
          stdin: encodeBase64("")
        },
        { headers }
      );

      const requestToken = submitRes.data.token;
      setStatus("polling");
      pollResult(requestToken, apiUrl, headers);

    } catch (err) {
      console.error(err);
      setStatus("error");
      setOutput(`Submission Error: ${err.message}\n\n(Note: The public API might be overloaded. Try again later.)`);
    }
  };

  const pollResult = async (requestToken, apiUrl, headers) => {
    const pollInterval = setInterval(async () => {
      try {
        const res = await axios.get(
          `${apiUrl}/${requestToken}?base64_encoded=true&fields=*`,
          { headers }
        );

        const result = res.data;
        if (result.status.id <= 2) return; // In Queue/Processing

        clearInterval(pollInterval);
        processResult(result);

      } catch (err) {
        clearInterval(pollInterval);
        setStatus("error");
        setOutput(`Polling Error: ${err.message}`);
      }
    }, 2000);
  };

  const processResult = (result) => {
    let finalOutput = "";
    const isSuccess = result.status.id === 3;

    if (result.stdout) finalOutput += decodeBase64(result.stdout);
    if (result.stderr) finalOutput += `\nError:\n${decodeBase64(result.stderr)}`;
    if (result.compile_output) finalOutput += `\nCompilation:\n${decodeBase64(result.compile_output)}`;

    if (!finalOutput && isSuccess) finalOutput = "Program executed successfully with no output.";

    setOutput(finalOutput);
    setStatus(isSuccess ? "success" : "error");
  };

  // Switch default code on language change
  useEffect(() => {
    if (code === DEFAULT_CODE[language] || !code) {
      setCode(DEFAULT_CODE[language]);
    }
  }, [language]);

  return (
    <div className="h-screen w-screen bg-gray-950 text-white overflow-hidden flex flex-col font-sans relative">

      {/* --- OVERLAYS --- */}

      {/* 1. TERMINATION SCREEN */}
      <AnimatePresence>
        {isTerminated && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-[100] bg-red-950/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
          >
            <motion.div
              initial={{ scale: 0.8, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-gray-900 border-2 border-red-500 rounded-2xl p-10 max-w-2xl shadow-2xl shadow-red-900/50"
            >
              <div className="flex justify-center mb-6">
                <div className="p-4 bg-red-500/20 rounded-full animate-pulse">
                  <Lock size={64} className="text-red-500" />
                </div>
              </div>
              <h1 className="text-4xl font-black text-white mb-4 tracking-tight">TEST TERMINATED</h1>
              <p className="text-xl text-gray-300 mb-8">
                You have exceeded the maximum number of allowed violations ({MAX_VIOLATIONS}).
                Your session has been locked and recorded.
              </p>
              <div className="p-4 bg-black/40 rounded-lg border border-red-500/30 text-red-300 font-mono text-sm">
                System Lock ID: {Math.random().toString(36).substr(2, 9).toUpperCase()}
              </div>
              <button
                onClick={() => window.location.reload()}
                className="mt-8 px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors"
              >
                Return to Home
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. WARNING BUZZER */}
      <AnimatePresence>
        {showWarning && !isTerminated && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.5 }}
              animate={{ scale: [1, 1.1, 1] }}
              exit={{ scale: 0.5 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="bg-gray-900 border-2 border-yellow-500 rounded-xl p-8 max-w-md shadow-2xl text-center"
            >
              <ShieldAlert size={64} className="text-yellow-500 mx-auto mb-4" />
              <h2 className="text-3xl font-bold text-white mb-2">VIOLATION DETECTED</h2>
              <p className="text-yellow-400 text-lg font-medium mb-6">
                {warningMsg}
              </p>

              <div className="flex items-center justify-center gap-2 mb-8">
                {[...Array(MAX_VIOLATIONS)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-3 w-12 rounded-full transition-colors ${i < violations ? 'bg-red-500' : 'bg-gray-700'}`}
                  />
                ))}
              </div>

              <p className="text-gray-400 text-sm mb-6">
                Warning {violations} of {MAX_VIOLATIONS}.
              </p>

              <button
                onClick={() => setShowWarning(false)}
                className="w-full py-3 bg-yellow-600 hover:bg-yellow-700 text-white font-bold rounded-lg transition-colors"
              >
                I Understand & Continue
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className={`h-16 border-b border-gray-800 bg-gray-900/50 flex items-center justify-between px-6 backdrop-blur-md z-10 ${isTerminated ? 'blur-sm pointer-events-none' : ''}`}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-lg">
            ⚡
          </div>
          <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            ProAssessment<span className="text-gray-500 font-light">.io</span>
          </h1>
        </div>

        {/* Status / Proctoring */}
        <div className="flex items-center gap-6">
          <AnimatePresence>
            {violations > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2 px-3 py-1 bg-red-500/10 border border-red-500/20 rounded-full text-red-500 text-sm font-medium animate-pulse"
              >
                <AlertTriangle size={16} />
                <span>Violations: {violations}/{MAX_VIOLATIONS}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1 bg-gray-800 rounded-full text-xs text-gray-400 border border-gray-700">
              {judge0Key ? <span className="text-green-400 flex items-center gap-1"><Zap size={12} fill="currentColor" /> Premium API</span> : <span className="text-yellow-400 flex items-center gap-1">● Public API</span>}
            </div>
            <div className={`w-2 h-2 rounded-full ${status === 'running' || status === 'polling' ? 'bg-yellow-500 animate-pulse' : 'bg-green-500'}`} />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className={`flex-1 flex overflow-hidden ${isTerminated ? 'blur-sm pointer-events-none select-none' : ''}`}>

        {/* Left Side: Problem & Editor */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="flex-1 flex flex-col border-r border-gray-800"
        >
          {/* Toolbar */}
          <div className="h-12 bg-gray-900/30 border-b border-gray-800 flex items-center justify-between px-4">
            <div className="flex items-center gap-4">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-gray-800 text-sm text-gray-300 px-3 py-1.5 rounded-md border border-gray-700 outline-none focus:border-blue-500 transition-colors"
                disabled={isTerminated}
              >
                <option value="python">Python (3.8.1)</option>
                <option value="c">C (GCC 9.2.0)</option>
                <option value="cpp">C++ (GCC 9.2.0)</option>
                <option value="java">Java (OpenJDK 13.0.1)</option>
                <option value="javascript">Node.js (12.14.0)</option>
              </select>
            </div>

            <button
              onClick={handleRun}
              disabled={status === 'running' || status === 'polling' || isTerminated}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md font-medium text-sm transition-all
                 ${status === 'running' || status === 'polling' || isTerminated
                  ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white hover:shadow-lg hover:shadow-blue-500/20'}`}
            >
              {status === 'running' || status === 'polling' ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />}
              {status === 'running' ? 'Sending...' : status === 'polling' ? 'Running...' : 'Run Code'}
            </button>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1 relative group">
            <Editor
              height="100%"
              language={language}
              value={code}
              onChange={(val) => setCode(val)}
              theme="vs-dark"
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: '"Fira Code", monospace',
                padding: { top: 20 },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                formatOnPaste: true,
                readOnly: isTerminated,
              }}
            />
          </div>
        </motion.div>

        {/* Right Side: Output / Terminal */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="w-[40%] bg-[#0d1117] flex flex-col"
        >
          <div className="h-12 border-b border-gray-800 flex items-center px-4 bg-gray-900/30">
            <div className="flex items-center gap-2 text-gray-400">
              <Terminal size={16} />
              <span className="text-sm font-medium">Console Output</span>
            </div>
          </div>

          <div className="flex-1 p-4 font-mono text-sm overflow-auto text-gray-300 leading-relaxed custom-scrollbar relative">
            {status === 'idle' && !output && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-600 gap-2 pointer-events-none">
                <Terminal size={48} className="opacity-20" />
                <p>Run your code to see output here.</p>
              </div>
            )}

            {(status === 'running' || status === 'polling') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-blue-400 gap-3 bg-[#0d1117]/80 backdrop-blur-sm z-10 transition-opacity">
                <div className="relative">
                  <div className="w-12 h-12 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin"></div>
                </div>
                <p className="animate-pulse">Compiling & Executing...</p>
              </div>
            )}

            {output && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="whitespace-pre-wrap break-all"
              >
                <div className={status === 'error' ? 'text-red-400' : 'text-green-300'}>
                  {output}
                </div>

                <div className="mt-6 pt-4 border-t border-gray-800 text-xs text-gray-500 flex items-center gap-1">
                  {status === 'success' ? <CheckCircle size={12} className="text-green-500" /> : <AlertTriangle size={12} className="text-red-500" />}
                  Process finished with exit code {status === 'success' ? '0' : '1'}
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
}

export default App;
