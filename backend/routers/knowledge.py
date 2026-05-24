import logging
import uuid

from fastapi import APIRouter, HTTPException

from models.schemas import DecomposeRequest, DecomposeResponse, GraphExport
from services.runtime import ai_decomposer, context_manager, cycle_detector
from utils.log_helpers import log_section

router = APIRouter(prefix="/api/v1/knowledge", tags=["knowledge"])
logger = logging.getLogger("knowledge_graph.rest")

MAX_DEPTH = 5


@router.post("/decompose", response_model=DecomposeResponse, response_model_by_alias=True)
async def decompose_concept(request: DecomposeRequest):
    trace_id = uuid.uuid4().hex[:12]
    concept = request.concept.strip()
    log_section(logger, f"[TRACE][REST][RECV][{trace_id}] received decompose request")
    logger.info(
        "[TRACE][REST][DECOMPOSE][%s] concept=%s | node_id=%s | depth=%s | mastered=%s | history_len=%s",
        trace_id,
        concept,
        request.node_id,
        request.current_depth,
        len(request.mastered_nodes),
        len(request.conversation_history),
    )

    if request.current_depth >= MAX_DEPTH:
        logger.warning("[TRACE][REST][DECOMPOSE][%s] rejected because max depth reached", trace_id)
        raise HTTPException(status_code=400, detail="Maximum decomposition depth reached.")

    cycle_detector.register_node(request.node_id, concept)

    compressed_context = context_manager.compress(
        mastered_nodes=request.mastered_nodes,
        history=request.conversation_history,
    )
    result = await ai_decomposer.decompose(
        concept=concept,
        depth=request.current_depth,
        context=compressed_context,
        mastered_nodes=request.mastered_nodes,
        trace_id=trace_id,
    )

    accepted_sub_nodes = []
    detected_cycles: list[str] = []
    registered_children: list[tuple[str, str]] = []

    for index, sub_node in enumerate(result.sub_nodes):
        if cycle_detector.would_create_cycle(request.node_id, sub_node.title):
            detected_cycles.append(sub_node.title)
            continue
        accepted_sub_nodes.append(sub_node)
        registered_children.append((f"{request.node_id}:{index}:{sub_node.title}", sub_node.title))

    cycle_detector.register_children(request.node_id, registered_children)

    logger.info(
        "[TRACE][REST][SEND][%s] decompose response | parent=%s sub_nodes=%s detected_cycles=%s",
        trace_id,
        request.node_id,
        len(accepted_sub_nodes),
        len(detected_cycles),
    )

    return DecomposeResponse(
        parentId=request.node_id,
        subNodes=accepted_sub_nodes,
        reasoning=result.reasoning,
        detectedCycles=detected_cycles,
        isAtomic=len(accepted_sub_nodes) == 0,
    )


@router.get("/node/{node_id}/path")
async def get_node_path(node_id: str):
    return {"path": cycle_detector.get_ancestor_path(node_id)}


@router.post("/export")
async def export_graph(graph_data: GraphExport):
    return {
        "node_count": len(graph_data.nodes),
        "edge_count": len(graph_data.edges),
        "download_url": "/static/exports/graph.png",
    }
