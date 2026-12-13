"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  bringNodeToFrontNormalized,
  clampCanvasZoom,
  computeAlignmentSnap,
  getNodesInsideZone,
  screenToCanvas,
  zoomViewportAroundPoint,
  type CanvasAlignmentGuide,
  type CanvasBoard,
  type CanvasNode,
  type CanvasViewport,
  type CanvasWorkspaceState,
} from "@/lib/research-canvas";
import { clampTilt } from "./canvasConstants";

type DragInteraction =
  | {
      kind: "pan";
      startClientX: number;
      startClientY: number;
      startViewport: CanvasViewport;
    }
  | {
      kind: "node";
      nodeId: string;
      startClientX: number;
      startClientY: number;
      lastClientX: number;
      lastClientY: number;
      startX: number;
      startY: number;
      attachedChildren: { id: string; startX: number; startY: number }[];
      moved: boolean;
      beforeSnapshot: CanvasWorkspaceState;
    }
  | {
      kind: "resize-zone";
      nodeId: string;
      startClientX: number;
      startClientY: number;
      startWidth: number;
      startHeight: number;
      moved: boolean;
      beforeSnapshot: CanvasWorkspaceState;
    }
  | {
      kind: "connect-drag";
      fromNodeId: string;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: "pinch";
      startDistance: number;
      startViewport: CanvasViewport;
      startMidX: number;
      startMidY: number;
    };

interface UseCanvasPointerInteractionsParams {
  stageRef: React.RefObject<HTMLDivElement | null>;
  workspaceRef: React.RefObject<CanvasWorkspaceState>;
  activeBoardRef: React.RefObject<CanvasBoard>;
  toolMode: "select" | "connect";
  connectSourceNodeId: string | null;
  setConnectSourceNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsBoardMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  mutateActiveBoard: (
    updater: (board: CanvasBoard) => CanvasBoard,
    options?: { recordUndo?: boolean; persist?: "immediate" | "debounced" | "memory" }
  ) => void;
  flushDirtyWorkspace: () => void;
  pushUndoSnapshot: (snapshot: CanvasWorkspaceState) => void;
  createEdgeBetween: (fromNodeId: string, toNodeId: string) => void;
  flashToast: (message: string, options?: { canUndo?: boolean }) => void;
}

export function useCanvasPointerInteractions({
  stageRef,
  workspaceRef,
  activeBoardRef,
  toolMode,
  connectSourceNodeId,
  setConnectSourceNodeId,
  setSelectedNodeId,
  setSelectedEdgeId,
  setIsBoardMenuOpen,
  mutateActiveBoard,
  flushDirtyWorkspace,
  pushUndoSnapshot,
  createEdgeBetween,
  flashToast,
}: UseCanvasPointerInteractionsParams) {
  const interactionRef = useRef<DragInteraction | null>(null);
  const activeTouchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [draggingZoneChildCount, setDraggingZoneChildCount] = useState<number>(0);
  const [dragTilt, setDragTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [liveWire, setLiveWire] = useState<{
    fromNodeId: string;
    toX: number;
    toY: number;
  } | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<CanvasAlignmentGuide[]>([]);

  // Wheel Zoom (non-passive agar halaman tidak ikut scroll saat zoom di Canvas)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" || target.closest("[data-canvas-scrollable='true']"))
      ) {
        return;
      }
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.09 : 0.917;
      mutateActiveBoard(
        (board) => {
          const nextZoom = clampCanvasZoom(board.viewport.zoom * zoomFactor);
          return {
            ...board,
            viewport: zoomViewportAroundPoint(board.viewport, nextZoom, pointerX, pointerY),
          };
        },
        { persist: "debounced" }
      );
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [mutateActiveBoard, stageRef]);

  // Global Pointer Move & Up untuk pan, drag node 2.5D, resize zone, dan tarik tali
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && activeTouchPointersRef.current.has(e.pointerId)) {
        activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      const interaction = interactionRef.current;
      if (!interaction) return;

      if (interaction.kind === "pinch") {
        const pts = Array.from(activeTouchPointersRef.current.values());
        const rect = stageRef.current?.getBoundingClientRect();
        if (pts.length < 2 || !rect) return;
        const currDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const currMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const currMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const nextZoom = clampCanvasZoom(
          interaction.startViewport.zoom * (currDist / Math.max(10, interaction.startDistance))
        );
        const zoomed = zoomViewportAroundPoint(
          interaction.startViewport,
          nextZoom,
          interaction.startMidX,
          interaction.startMidY
        );
        mutateActiveBoard(
          (board) => ({
            ...board,
            viewport: {
              zoom: zoomed.zoom,
              x: Math.round(zoomed.x + (currMidX - interaction.startMidX)),
              y: Math.round(zoomed.y + (currMidY - interaction.startMidY)),
            },
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "pan") {
        const dx = e.clientX - interaction.startClientX;
        const dy = e.clientY - interaction.startClientY;
        mutateActiveBoard(
          (board) => ({
            ...board,
            viewport: {
              ...board.viewport,
              x: Math.round(interaction.startViewport.x + dx),
              y: Math.round(interaction.startViewport.y + dy),
            },
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "node") {
        const zoom = activeBoardRef.current.viewport.zoom || 1;
        const totalDx = (e.clientX - interaction.startClientX) / zoom;
        const totalDy = (e.clientY - interaction.startClientY) / zoom;
        const stepDx = e.clientX - interaction.lastClientX;
        const stepDy = e.clientY - interaction.lastClientY;
        interaction.lastClientX = e.clientX;
        interaction.lastClientY = e.clientY;

        if (!interaction.moved && (Math.abs(totalDx) > 2 || Math.abs(totalDy) > 2)) {
          interaction.moved = true;
          setDraggingNodeId(interaction.nodeId);
          setDraggingZoneChildCount(interaction.attachedChildren.length);
        }

        if (interaction.moved) {
          setDragTilt({
            rx: clampTilt(-stepDy * 0.45),
            ry: clampTilt(stepDx * 0.45),
          });
          let nextX = Math.round(interaction.startX + totalDx);
          let nextY = Math.round(interaction.startY + totalDy);
          const draggedNode = activeBoardRef.current.nodes.find((n) => n.id === interaction.nodeId);

          if (draggedNode && draggedNode.type !== "zone" && !e.altKey) {
            const snap = computeAlignmentSnap(
              draggedNode,
              nextX,
              nextY,
              activeBoardRef.current.nodes,
              8
            );
            nextX = snap.x;
            nextY = snap.y;
            setAlignmentGuides(snap.guides);
          } else {
            setAlignmentGuides([]);
          }

          const appliedDx = nextX - interaction.startX;
          const appliedDy = nextY - interaction.startY;
          const childOffsets =
            interaction.attachedChildren.length > 0
              ? new Map(
                  interaction.attachedChildren.map((child) => [
                    child.id,
                    {
                      x: Math.round(child.startX + appliedDx),
                      y: Math.round(child.startY + appliedDy),
                    },
                  ])
                )
              : null;
          mutateActiveBoard(
            (board) => ({
              ...board,
              nodes: board.nodes.map((n) => {
                if (n.id === interaction.nodeId) {
                  return { ...n, x: nextX, y: nextY };
                }
                const movedChild = childOffsets?.get(n.id);
                if (movedChild) {
                  return { ...n, x: movedChild.x, y: movedChild.y };
                }
                return n;
              }),
            }),
            { persist: "memory" }
          );
        }
        return;
      }

      if (interaction.kind === "resize-zone") {
        const zoom = activeBoardRef.current.viewport.zoom || 1;
        const dx = (e.clientX - interaction.startClientX) / zoom;
        const dy = (e.clientY - interaction.startClientY) / zoom;
        if (!interaction.moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
          interaction.moved = true;
        }
        const nextW = Math.max(280, Math.min(1800, Math.round(interaction.startWidth + dx)));
        const nextH = Math.max(200, Math.min(1400, Math.round(interaction.startHeight + dy)));
        mutateActiveBoard(
          (board) => ({
            ...board,
            nodes: board.nodes.map((n) =>
              n.id === interaction.nodeId && n.type === "zone"
                ? { ...n, width: nextW, height: nextH }
                : n
            ),
          }),
          { persist: "memory" }
        );
        return;
      }

      if (interaction.kind === "connect-drag") {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect) return;
        const dist = Math.hypot(
          e.clientX - interaction.startClientX,
          e.clientY - interaction.startClientY
        );
        if (dist > 6) {
          interaction.moved = true;
        }
        if (interaction.moved) {
          const worldPt = screenToCanvas(
            e.clientX - rect.left,
            e.clientY - rect.top,
            activeBoardRef.current.viewport
          );
          setLiveWire({
            fromNodeId: interaction.fromNodeId,
            toX: worldPt.x,
            toY: worldPt.y,
          });
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        activeTouchPointersRef.current.delete(e.pointerId);
      }
      const interaction = interactionRef.current;
      if (!interaction) return;
      if (interaction.kind === "pinch" && activeTouchPointersRef.current.size >= 2) {
        return;
      }
      interactionRef.current = null;

      if (interaction.kind === "pan" || interaction.kind === "pinch") {
        flushDirtyWorkspace();
        return;
      }

      if (interaction.kind === "node") {
        setDraggingNodeId(null);
        setDraggingZoneChildCount(0);
        setDragTilt({ rx: 0, ry: 0 });
        setAlignmentGuides([]);
        if (interaction.moved) {
          pushUndoSnapshot(interaction.beforeSnapshot);
          mutateActiveBoard((board) => ({ ...board, updatedAt: new Date().toISOString() }), {
            persist: "immediate",
          });
        } else {
          flushDirtyWorkspace();
        }
        return;
      }

      if (interaction.kind === "resize-zone") {
        if (interaction.moved) {
          pushUndoSnapshot(interaction.beforeSnapshot);
          mutateActiveBoard((board) => ({ ...board, updatedAt: new Date().toISOString() }), {
            persist: "immediate",
          });
        } else {
          flushDirtyWorkspace();
        }
        return;
      }

      if (interaction.kind === "connect-drag") {
        if (interaction.moved) {
          const hitEl = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const pinEl = hitEl?.closest("[data-pin-node-id]") as HTMLElement | null;
          const cardEl = hitEl?.closest("[data-node-id]") as HTMLElement | null;
          const targetId =
            pinEl?.getAttribute("data-pin-node-id") || cardEl?.getAttribute("data-node-id");

          if (targetId && targetId !== interaction.fromNodeId) {
            createEdgeBetween(interaction.fromNodeId, targetId);
          }
          setConnectSourceNodeId(null);
        }
        setLiveWire(null);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [
    activeBoardRef,
    createEdgeBetween,
    flushDirtyWorkspace,
    mutateActiveBoard,
    pushUndoSnapshot,
    setConnectSourceNodeId,
    stageRef,
  ]);

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "touch") {
        activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPointersRef.current.size === 2) {
          const pts = Array.from(activeTouchPointersRef.current.values());
          const rect = stageRef.current?.getBoundingClientRect();
          if (rect) {
            setDraggingNodeId(null);
            setDragTilt({ rx: 0, ry: 0 });
            interactionRef.current = {
              kind: "pinch",
              startDistance: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
              startViewport: { ...activeBoardRef.current.viewport },
              startMidX: (pts[0].x + pts[1].x) / 2 - rect.left,
              startMidY: (pts[0].y + pts[1].y) / 2 - rect.top,
            };
          }
          return;
        }
      }

      if (e.button !== 0 && e.button !== 1) return;
      const target = e.target as HTMLElement;
      if (target.closest("[data-node-id]") || target.closest("[data-edge-ui='true']")) {
        return;
      }
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setIsBoardMenuOpen(false);

      if (connectSourceNodeId && toolMode === "select") {
        setConnectSourceNodeId(null);
      }

      interactionRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewport: { ...activeBoardRef.current.viewport },
      };
    },
    [
      activeBoardRef,
      connectSourceNodeId,
      setConnectSourceNodeId,
      setIsBoardMenuOpen,
      setSelectedEdgeId,
      setSelectedNodeId,
      stageRef,
      toolMode,
    ]
  );

  const handleCardPointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;

      if (connectSourceNodeId && connectSourceNodeId !== nodeId) {
        e.stopPropagation();
        createEdgeBetween(connectSourceNodeId, nodeId);
        setConnectSourceNodeId(null);
        return;
      }

      if (toolMode === "connect") {
        e.stopPropagation();
        setConnectSourceNodeId(nodeId);
        flashToast("Pilih kartu tujuan untuk menyambung tali merah");
        return;
      }

      const node = activeBoardRef.current.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);

      if (node.type !== "zone") {
        const maxZ = activeBoardRef.current.nodes.reduce(
          (acc, n) => (n.type === "zone" ? acc : Math.max(acc, n.zIndex)),
          0
        );
        if (node.zIndex < maxZ || maxZ > activeBoardRef.current.nodes.length) {
          mutateActiveBoard(
            (b) => ({
              ...b,
              nodes: bringNodeToFrontNormalized(b.nodes, nodeId),
            }),
            { persist: "memory" }
          );
        }
      }

      const attachedChildren =
        node.type === "zone" && !e.altKey
          ? getNodesInsideZone(node, activeBoardRef.current.nodes)
              .map((childId) => activeBoardRef.current.nodes.find((n) => n.id === childId))
              .filter((n): n is CanvasNode => Boolean(n))
              .map((child) => ({ id: child.id, startX: child.x, startY: child.y }))
          : [];

      interactionRef.current = {
        kind: "node",
        nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        startX: node.x,
        startY: node.y,
        attachedChildren,
        moved: false,
        beforeSnapshot: workspaceRef.current,
      };
    },
    [
      activeBoardRef,
      connectSourceNodeId,
      createEdgeBetween,
      flashToast,
      mutateActiveBoard,
      setConnectSourceNodeId,
      setSelectedEdgeId,
      setSelectedNodeId,
      toolMode,
      workspaceRef,
    ]
  );

  const handlePinPointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      interactionRef.current = {
        kind: "connect-drag",
        fromNodeId: nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
    },
    []
  );

  const handlePinClick = useCallback(
    (nodeId: string, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!connectSourceNodeId) {
        setConnectSourceNodeId(nodeId);
        flashToast("Pin aktif — klik pin atau kartu lain untuk tarik tali merah");
        return;
      }
      if (connectSourceNodeId === nodeId) {
        setConnectSourceNodeId(null);
        return;
      }
      createEdgeBetween(connectSourceNodeId, nodeId);
      setConnectSourceNodeId(null);
    },
    [connectSourceNodeId, createEdgeBetween, flashToast, setConnectSourceNodeId]
  );

  const handleResizeZonePointerDown = useCallback(
    (nodeId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      const node = activeBoardRef.current.nodes.find((n) => n.id === nodeId);
      if (!node || node.type !== "zone") return;
      interactionRef.current = {
        kind: "resize-zone",
        nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWidth: node.width,
        startHeight: node.height,
        moved: false,
        beforeSnapshot: workspaceRef.current,
      };
    },
    [activeBoardRef, workspaceRef]
  );

  return {
    draggingNodeId,
    draggingZoneChildCount,
    dragTilt,
    liveWire,
    setLiveWire,
    alignmentGuides,
    handleStagePointerDown,
    handleCardPointerDown,
    handlePinPointerDown,
    handlePinClick,
    handleResizeZonePointerDown,
  };
}
