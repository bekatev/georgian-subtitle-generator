'use client';

import { useState } from 'react';

export default function TestPage() {
  const [logs, setLogs] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
    console.log(message);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      addLog('File change event triggered');
      
      if (!e.target.files || e.target.files.length === 0) {
        addLog('No files in event');
        return;
      }
      
      const selectedFile = e.target.files[0];
      addLog(`File object received: ${selectedFile.name}`);
      addLog(`File size: ${selectedFile.size} bytes`);
      addLog(`File type: ${selectedFile.type}`);
      
      setFile(selectedFile);
      addLog('File state updated successfully');
      
    } catch (error: unknown) {
      const err = error as Error;
      addLog(`ERROR in handleFileSelect: ${err.message}`);
      addLog(`Error stack: ${err.stack}`);
    }
  };

  const testFormData = () => {
    if (!file) {
      addLog('No file selected');
      return;
    }

    try {
      addLog('Creating FormData...');
      const formData = new FormData();
      
      addLog('Appending file to FormData...');
      formData.append('video', file);
      
      addLog('FormData created successfully');
      addLog(`FormData has video: ${formData.has('video')}`);
      
    } catch (error: unknown) {
      const err = error as Error;
      addLog(`ERROR in testFormData: ${err.message}`);
      addLog(`Error stack: ${err.stack}`);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">File Upload Diagnostic</h1>
        
        <div className="space-y-4">
          <div>
            <p className="mb-2 font-medium">Test 1: Basic File Input</p>
            <input
              type="file"
              onChange={handleFileSelect}
              className="border p-2 rounded"
            />
          </div>

          {file && (
            <div>
              <p className="mb-2 font-medium">Test 2: FormData Creation</p>
              <button
                onClick={testFormData}
                className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
              >
                Test FormData
              </button>
            </div>
          )}

          <div className="mt-6">
            <p className="font-medium mb-2">Browser Info:</p>
            <div className="bg-gray-100 dark:bg-gray-800 p-3 rounded text-sm space-y-1">
              <p>User Agent: {typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}</p>
              <p>Platform: {typeof navigator !== 'undefined' ? navigator.platform : 'N/A'}</p>
            </div>
          </div>

          <div className="mt-6">
            <p className="font-medium mb-2">Logs:</p>
            <div className="bg-gray-100 dark:bg-gray-800 p-3 rounded h-64 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-gray-500">No logs yet. Try selecting a file.</p>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className="text-xs mb-1 font-mono">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded">
            <p className="text-sm">
              <strong>Instructions:</strong> Try selecting a video file and watch the logs. 
              Take a screenshot of the logs and any errors that appear. This will help us 
              identify exactly what&apos;s causing &quot;The string did not match the expected pattern&quot; error.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
