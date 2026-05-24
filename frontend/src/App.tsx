import { useEffect, useRef } from 'react';
import { AppHeader } from './components/AppHeader';
import { KnowledgeCanvas } from './components/KnowledgeCanvas';
import { NodeDetailPanel, PanelToggleButton } from './components/NodeDetailPanel';
import { RootTopicBar } from './components/RootTopicBar';
import { ToastStack } from './components/ToastStack';
import { useKnowledgeStore } from './store/knowledgeStore';

function App() {
  const initWebSocket = useKnowledgeStore(state => state.initWebSocket);
  const closeWebSocket = useKnowledgeStore(state => state.closeWebSocket);
  const selectedNodeId = useKnowledgeStore(state => state.selectedNodeId);
  const panelOpen = useKnowledgeStore(state => state.panelOpen);
  const setPanelOpen = useKnowledgeStore(state => state.setPanelOpen);
  const nodes = useKnowledgeStore(state => state.nodes);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);
  const showPanel = panelOpen && Boolean(selectedNode);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    initWebSocket();

    return () => {
      mountedRef.current = false;
      // React StrictMode 会立刻卸载再挂载，延迟关闭避免打断正在握手的 WebSocket
      window.setTimeout(() => {
        if (!mountedRef.current) closeWebSocket();
      }, 120);
    };
  }, [closeWebSocket, initWebSocket]);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-slate-50">
      <AppHeader />
      <div className="flex h-full flex-col pt-[3.75rem]">
        <RootTopicBar />
        <div className="relative flex min-h-0 flex-1">
          <div className="min-w-0 flex-1">
            <KnowledgeCanvas />
          </div>
          {showPanel && (
            <>
              <button
                type="button"
                className="fixed inset-0 top-[3.75rem] z-30 bg-slate-900/30 lg:hidden"
                aria-label="关闭面板"
                onClick={() => setPanelOpen(false)}
              />
              <div className="fixed inset-y-[3.75rem] right-0 z-40 flex w-full max-w-md lg:static lg:z-auto lg:w-auto">
                <NodeDetailPanel />
              </div>
            </>
          )}
        </div>
      </div>
      <ToastStack />
      <PanelToggleButton />
    </div>
  );
}

export default App;
