// Graph.cpp
//
// Author: 
// Date: 2025-06-14
// Copyright (c) 2025 Hefei Jiushao Intelligent Technology Co., Ltd. All rights reserved.
//
// Implementation of Graph class with adjacency list and freelist.

#include <geometry/MIRGen/Database/DFiseBuilder.h>
#define TBB_SUPPRESS_DEPRECATED_MESSAGES 1
#include <tbb/parallel_for.h>
#include <atomic>
#include <algorithm>
#include <execution>
#include <string>
#include <numeric>
#include <chrono>
#include <iostream>
#include <iomanip>


namespace next_gsp {

template <typename IDType, typename ValueType>
DFiseBuilderBase<IDType, ValueType>::DFiseBuilderBase(IDType nVerts, std::vector<std::array<IDType, 4>> &&tets) {
    nVertices = nVerts;
    cellVertices = std::move(tets);
}

template <typename IDType, typename ValueType>
void DFiseBuilderBase<IDType, ValueType>::ClearLink() {
    
    faceVertices.clear();

    // 
    edges.clear();
    faces.clear();
    cells.clear();

    // 
    edgeCellsOffset.clear();
    edgeCells.clear();
    vertexCellsOffset.clear();
    vertexCells.clear();
}

#define NOT_STORE_FIRST_KEY

// given cellVertices, generate other links
template <typename IDType, typename ValueType>
void DFiseBuilderBase<IDType, ValueType>::BuildLink(bool verbose) {

    constexpr bool debug_log = false;


    // === TET version 1 ===
    //***************************************************************************************************************
    //                                 *** TET ***                                                                    
    //            NODES                                 EDGES                                   FACES                 
    //              3                                                                                                 
    //              ●                                    ●                                        ●                   
    //             / \  +                               / \   +                                  / \   +              
    //            /   \     +                          /   \     5                              /   \     +           
    //           /     \        +                     /     \        +                 1-------/--   \        +       
    //          /       \           ● 2              /       \           ●                    /       \    0      ●   
    //         /         \      +  /                2         4      +  /                    /         \      +  /    
    //        /           \  +    /                /           \  +    /                    /    2      \ +     /     
    //       /           + \     /                /          1  \     3                    /          +  \     /      
    //      /       +       \   /                /       +       \   /                    /       +       \   /       
    //     /   +             \ /                /   +             \ /                    /   +          |  \ /        
    //  0 ●-------------------●1               ●---------0---------●                    ●---------------|---●         
    //                                                                                                    3           
    //****************************************************************************************************************
    static constexpr int8_t TetEdges[6][2] = {
        {0,1},  // e0
        {0,2},  // e1
        {0,3},  // e2
        {1,2},  // e3
        {1,3},  // e4
        {2,3}   // e5
    };

    static constexpr int8_t TetFacesByEdge[4][3] = {
        {  4, -6, -4 }, // opposite v0, face 0: (1,3,2)
        {  1,  5, -3 }, // opposite v1, face 1: (0,2,3)
        {  2, -5, -1 }, // opposite v2, face 2: (0,3,1)
        {  0,  3, -2 }  // opposite v3, face 3: (0,1,2)
    };

    // === TET version 2 ===
    //***************************************************************************************************************
    //                                 *** TET ***                                                                    
    //            NODES                                 EDGES                                   FACES                 
    //              3                                                                                                 
    //              ●                                    ●                                        ●                   
    //             / \  +                               / \   +                                  / \   +              
    //            /   \     +                          /   \     5                              /   \     +           
    //           /     \        +                     /     \        +                 1-------/--   \        +       
    //          /       \           ● 2              /       \           ●                    /       \    0      ●   
    //         /         \      +  /                3         4      +  /                    /         \      +  /    
    //        /           \  +    /                /           \  +    /                    /    2      \ +     /     
    //       /           + \     /                /          2  \     1                    /          +  \     /      
    //      /       +       \   /                /       +       \   /                    /       +       \   /       
    //     /   +             \ /                /   +             \ /                    /   +          |  \ /        
    //  0 ●-------------------●1               ●---------0---------●                    ●---------------|---●         
    //                                                                                                    3           
    //****************************************************************************************************************
    // static constexpr int8_t TetEdges[6][2] = {
    //     {0,1},  // e0
    //     {1,2},  // e1
    //     {0,2},  // e2
    //     {0,3},  // e3
    //     {1,3},  // e4
    //     {2,3}   // e5
    // };

    // static constexpr int8_t TetFacesByEdge[4][3] = {
    //     {  4, -6, -2 }, // opposite v0, face 0: (1,3,2)
    //     {  2,  5, -4 }, // opposite v1, face 1: (0,2,3)
    //     {  3, -5, -1 }, // opposite v2, face 2: (0,3,1)
    //     {  0,  1, -3 }  // opposite v3, face 3: (0,1,2)
    // };

    struct EdgeEmit {
        // IDType v0;
        IDType v1;           // v0 is implicit = bucket
        IDType cell;
        uint8_t localEdge;   // 0..5
    };

    struct FaceEmit {
        IDType e1, e2;       // e0 implicit = bucket
        IDType cell;
        uint8_t localFace;   // 0..3
    };

    // start building

    const IDType nCells = static_cast<IDType>(cellVertices.size());
    edges.clear();
    faces.clear();
    fastVectorResize(cells, nCells);

    // ============================================================
    // PASS 1: BUILD UNIQUE EDGES (vertex-anchored CSR)
    // ============================================================

    auto start = std::chrono::high_resolution_clock::now();

    // ---- Count

    std::vector<IDType> edgeCount;
    fastVectorResize(edgeCount, nVertices);

    std::vector<std::atomic<IDType>> edgeCountAtomic(nVertices);
    for (IDType i = 0; i < nVertices; ++i) {
        edgeCountAtomic[i].store(0, std::memory_order_relaxed);
    }

    // 224.169 ms -> 42.415 ms
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nCells), [&](const tbb::blocked_range<IDType>& r) 
    {
        // tbb::blocked_range<IDType> r(0, nCells);
        for (IDType cid = r.begin(); cid != r.end(); ++cid) {
            const auto& cv = cellVertices[cid];
            for (int e = 0; e < 6; ++e) {
                IDType a = cv[TetEdges[e][0]];
                IDType b = cv[TetEdges[e][1]];
                IDType v0 = (a < b) ? a : b;
                // edgeCount[v0]++;
                edgeCountAtomic[v0].fetch_add(1, std::memory_order_relaxed);
            }
        }
    });

    for (IDType i = 0; i < nVertices; ++i) {
        edgeCount[i] = edgeCountAtomic[i].load(std::memory_order_relaxed);
    }

    auto duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build edge phase counting pass! time:  " << duration / 1000.0 << " ms\n";
    }

    // ---- Prefix scan

    start = std::chrono::high_resolution_clock::now();
    
    std::vector<IDType> edgeOffset(nVertices + 1, 0);
    // std::vector<IDType> edgeOffset;
    // fastVectorResize(edgeOffset, nVertices + 1);
    // edgeOffset[0] = 0;

    // 2.98 ms
    // std::exclusive_scan(std::execution::par, edgeCount.begin(), edgeCount.end(), edgeOffset.begin(), IDType{0});
    // edgeOffset[nVertices] = edgeOffset[nVertices - 1] + edgeCount[nVertices - 1];
    std::inclusive_scan(std::execution::par, edgeCount.begin(), edgeCount.end(), edgeOffset.begin() + 1);

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build edge phase prefix scan pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {

        // edgeCount
        for (IDType i = 0; i < nVertices; ++i) {
            std::cout << "edgeCount[" << i << "] = " << edgeCount[i] << "\n";
        }

        // edgeOffset
        for (IDType i = 0; i <= nVertices; ++i) {
            std::cout << "edgeOffset[" << i << "] = " << edgeOffset[i] << "\n";
        }
    }
    

    start = std::chrono::high_resolution_clock::now();

    const IDType edgeEmitSize = edgeOffset[nVertices];

    std::vector<EdgeEmit> edgeEmits;  
    fastVectorResize(edgeEmits, edgeEmitSize);      // this init is very slow, 300ms if not fastVectorResize
    // std::vector<IDType> edgeCursor = edgeOffset;    // this copy is very fast
    std::vector<std::atomic<IDType>> edgeCursorAtomic(nVertices);
    for (IDType i = 0; i < nVertices; ++i) {
        edgeCursorAtomic[i].store(edgeOffset[i], std::memory_order_relaxed);
    }

    // ---- Emit

    // parallel version:  523.166 ms -> 147.445 ms  
    // pure non-atomic version: 123.688 ms, so atomic overhead is about 20%, not dominant
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nCells), [&](const tbb::blocked_range<IDType>& r) {
        for (IDType cid = r.begin(); cid != r.end(); ++cid) {
        // for (IDType cid = 0; cid < nCells; ++cid) {
            const auto& cv = cellVertices[cid];
            for (int e = 0; e < 6; ++e) {
                IDType a = cv[TetEdges[e][0]];
                IDType b = cv[TetEdges[e][1]];
                IDType v0 = (a < b) ? a : b;
                IDType v1 = (a < b) ? b : a;

                IDType pos = edgeCursorAtomic[v0].fetch_add(1, std::memory_order_relaxed);
                // IDType pos = edgeCursor[v0]++;
                edgeEmits[pos] = {v1, cid, static_cast<uint8_t>(e) };
                // edgeEmits[pos] = {v0, v1, cid, static_cast<uint8_t>(e) };
            }
        }
    });
    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build edge phase emit pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {
        for (IDType i = 0; i < nVertices; ++i) {
            auto pos0 = edgeOffset[i];
            auto pos1 = edgeOffset[i + 1];
            for (IDType j = pos0; j < pos1; ++j) {
                const auto& ee = edgeEmits[j];
                std::cout << "edgeEmits[" << j << "]: v0=" << i << " v1=" << ee.v1 << " cell=" << ee.cell << " localEdge=" << (int)ee.localEdge << "\n";
            }
        }
    }

    start = std::chrono::high_resolution_clock::now();

    // ---- Local sort + dedup + compact
    // ser local sort 2633.97 ms
    // par local sort 34.612 ms 246.287 ms   two id 405.962 ms
    // ser global sort 3076.45 ms
    // par global sort 545.099 ms
    // hash 20086.9 ms
    std::vector<IDType> compactEdgeCount(nVertices, 0);
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nVertices), [&](const tbb::blocked_range<IDType>& r) {
        // const tbb::blocked_range<IDType> r(0, nVertices);

        // const IDType batchSize = 1;  // merge 10 vertices per sort
        // for (IDType batchBegin = r.begin(); batchBegin < r.end(); batchBegin += batchSize) {
        //     IDType batchEnd = std::min(batchBegin + batchSize, r.end());
        //     IDType begin = edgeOffset[batchBegin];
        //     IDType end   = edgeOffset[batchEnd];
        for (IDType v0 = r.begin(); v0 != r.end(); ++v0) {
            IDType begin = edgeOffset[v0];
            IDType end   = edgeOffset[v0 + 1];

            if (begin == end) {
                // compactEdgeCount[v0] = 0;
                continue;
            }

            // local sort of bucket: dominant is compare count, not traffic of element size
            auto* ptr = &edgeEmits[begin];
            std::sort(ptr, ptr + (end - begin), [](const EdgeEmit& a, const EdgeEmit& b) {
                // return std::tie(a.v0, a.v1) < std::tie(b.v0, b.v1);
                return a.v1 < b.v1;
            });

            // local virutal compact of bucket
            IDType write = begin;
            for (IDType i = begin; i < end; ++i) {
                if (i == begin || edgeEmits[i].v1 != edgeEmits[i - 1].v1) {
                    // edgeEmits[write++] = edgeEmits[i];  // local compact
                    write++;
                }
            }

            compactEdgeCount[v0] = write - begin;  // new size of this bucket after compact
        }
    });

    // count: output.begin() + 1 -> output.end()  >= input.begin() -> input.end()
    std::vector<IDType> compactEdgeOffset;
    fastVectorResize(compactEdgeOffset, nVertices + 1);
    compactEdgeOffset[0] = 0;
    std::inclusive_scan(std::execution::par, compactEdgeCount.begin(), compactEdgeCount.end(), compactEdgeOffset.begin() + 1);

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build edge phase par local sort-count pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {
        // compactEdgeCount
        for (IDType i = 0; i < nVertices; ++i) {
            std::cout << "compactEdgeCount[" << i << "] = " << compactEdgeCount[i] << "\n";
        }

        // compactEdgeOffset
        for (IDType i = 0; i <= nVertices; ++i) {
            std::cout << "compactEdgeOffset[" << i << "] = " << compactEdgeOffset[i] << "\n";
        }

        for (IDType i = 0; i < nVertices; ++i) {
            auto pos0 = edgeOffset[i];
            auto pos1 = edgeOffset[i + 1];
            // auto count = compactEdgeCount[i];
            for (IDType j = pos0; j < pos1; ++j) {
                const auto& ee = edgeEmits[j];
                std::cout << "edgeEmits[" << j << "]: v0=" << i << " v1=" << ee.v1 << " cell=" << ee.cell << " localEdge=" << (int)ee.localEdge << "\n";
            }
        }
    }

    // ---- gather phase: eid assignment
    start = std::chrono::high_resolution_clock::now();

    const IDType nEdges = compactEdgeOffset[nVertices];
    fastVectorResize(edges, nEdges);

    std::vector<std::array<IDType,6>> cellEdges;
    fastVectorResize(cellEdges, nCells);

    tbb::parallel_for(tbb::blocked_range<IDType>(0, nVertices), [&](const tbb::blocked_range<IDType>& r) {
        for (IDType v0 = r.begin(); v0 != r.end(); ++v0) {

            // scan without compact
            IDType localBegin = edgeOffset[v0];
            IDType localEnd = edgeOffset[v0 + 1];
            IDType localCount = localEnd - localBegin;
            if (localCount == 0) continue;

            IDType eidBase = compactEdgeOffset[v0];
            IDType eid = eidBase - 1; // current eid - 1
            for (IDType i = localBegin; i < localEnd; ++i) {
                const EdgeEmit& ee = edgeEmits[i];

                // ---- build global edge list
                if (i == localBegin || ee.v1 != edgeEmits[i - 1].v1) {
                    eid++;
                    edges[eid] = { v0, ee.v1 };
                }

                // ---- assign to cellEdges with orientation
                IDType a = cellVertices[ee.cell][TetEdges[ee.localEdge][0]];
                IDType b = cellVertices[ee.cell][TetEdges[ee.localEdge][1]];
                bool reversed = (a > b);
                auto localEdge = ee.localEdge;
                cellEdges[ee.cell][localEdge] = reversed ? (-eid - 1) : eid;

                // if constexpr (debug_log) {
                //     std::cout << "cell " << ee.cell << " localEdge " << (int)localEdge << " assigned eid " << ((reversed) ? (-eid - 1) : eid) << "\n";
                // }
            }

            // // scan with compact
            // IDType localBegin = edgeOffset[v0];
            // IDType localCount = compactEdgeCount[v0];
            // if (localCount == 0) continue;

            // IDType eidBase = compactEdgeOffset[v0];

            // for (IDType i = 0; i < localCount; ++i) {
            //     IDType eid = eidBase + i;
            //     const EdgeEmit& ee = edgeEmits[localBegin + i];

            //     // ---- build global edge list
            //     edges[eid] = { v0, ee.v1 };

            //     // ---- assign to cellEdges with orientation
            //     IDType a = cellVertices[ee.cell][TetEdges[ee.localEdge][0]];
            //     IDType b = cellVertices[ee.cell][TetEdges[ee.localEdge][1]];
            //     bool reversed = (a > b);
            //     auto localEdge = ee.localEdge;
            //     // localEdge = localEdge >= 3 ? 0 : localEdge;
            //     cellEdges[ee.cell][localEdge] = reversed ? (-eid - 1) : eid;

            //     std::cout << "cell " << ee.cell << " localEdge " << (int)localEdge << " assigned eid " << ((reversed) ? (-eid - 1) : eid) << "\n";
            // }
        }
    });

    
    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build edge phase compact and eid assignment pass! time:  " << duration / 1000.0 << " ms\n";
    }


    if constexpr (debug_log) {
        for (IDType i = 0; i < nEdges; ++i) {
            const auto& e = edges[i];
            std::cout << "edge[" << i << "]: v0=" << e[0] << " v1=" << e[1] << "\n";
        }

        for (IDType cid = 0; cid < nCells; ++cid) {
            const auto& ce = cellEdges[cid];
            std::cout << "cellEdges[" << cid << "] = ";
            for (int e = 0; e < 6; ++e) {
                auto eid = ce[e];
                std::cout << eid << "<" << edges[AbsID(eid)][0] << "," << edges[AbsID(eid)][1] << "> ";
            }
            std::cout << "\n";
        }
    }

    // ============================================================
    // PASS 2: BUILD UNIQUE FACES (edge-anchored CSR)
    // ============================================================


    start = std::chrono::high_resolution_clock::now();
    
    // std::vector<IDType> faceCount(nEdges, 0);
    std::vector<IDType> faceCount;
    fastVectorResize(faceCount, nEdges);

    std::vector<std::atomic<IDType>> faceCountAtomic(nEdges);
    for (IDType i = 0; i < nEdges; ++i) {
        faceCountAtomic[i].store(0, std::memory_order_relaxed);
    }

    // ---- Count

    // 364.952 ms -> 254.663 ms
    // ser + non-actomic    : 504.7 ms
    // par + non-atomic     : 61.985 ms
    // par + atomic         : 148.991 ms
    // ser + atomic         : 635.356 ms
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nCells), [&](const tbb::blocked_range<IDType>& r) 
    {
        // tbb::blocked_range<IDType> r(0, nCells);
        for (IDType cid = r.begin(); cid != r.end(); ++cid) {
            // here must not be reference, so we load all data into cache line once
            const auto ce = cellEdges[cid];
            for (int f = 0; f < 4; ++f) {
                IDType e0 = AbsID(ce[AbsID(TetFacesByEdge[f][0])]);
                IDType e1 = AbsID(ce[AbsID(TetFacesByEdge[f][1])]);
                IDType e2 = AbsID(ce[AbsID(TetFacesByEdge[f][2])]);

                IDType emin = e0;
                emin = (e1 < emin) ? e1 : emin;
                emin = (e2 < emin) ? e2 : emin;
                // faceCount[emin]++;
                faceCountAtomic[emin].fetch_add(1, std::memory_order_relaxed);

                // std::cout << "e0: " << e0 << " e1: " << e1 << " e2: " << e2 << "\n";
            }
        }
    });

    for (IDType i = 0; i < nEdges; ++i) {
        faceCount[i] = faceCountAtomic[i].load(std::memory_order_relaxed);
    }

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build face phase count pass! time:  " << duration / 1000.0 << " ms\n";
    }

    // ---- Prefix scan
    start = std::chrono::high_resolution_clock::now();

    // fastVectorResize slow here
    // std::vector<IDType> faceOffset(nEdges + 1, 0);
    std::vector<IDType> faceOffset;
    fastVectorResize(faceOffset, nEdges + 1);
    faceOffset[0] = 0;
    std::inclusive_scan(std::execution::par, faceCount.begin(), faceCount.end(), faceOffset.begin() + 1);

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build face phase prefix scan pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {

        // faceCount
        for (IDType i = 0; i < nEdges; ++i) {
            std::cout << "faceCount[" << i << "] = " << faceCount[i] << "\n";
        }

        // faceOffset
        for (IDType i = 0; i <= nEdges; ++i) {
            std::cout << "faceOffset[" << i << "] = " << faceOffset[i] << "\n";
        }
    }


    start = std::chrono::high_resolution_clock::now();

    std::vector<FaceEmit> faceEmits;
    fastVectorResize(faceEmits, faceOffset[nEdges]);
    // std::vector<IDType> faceCursor = faceOffset;
    std::vector<std::atomic<IDType>> faceCursorAtomic(nEdges);   // = faceOffset;
    for (IDType i = 0; i < nEdges; ++i) {
        faceCursorAtomic[i].store(faceOffset[i], std::memory_order_relaxed);
    }

    // ---- Emit

    // ser + non-atomic : 769.689 ms
    // ser + atomic     : 960.323 ms
    // par + non-atomic : 137.897 ms
    // par + atomic     : 237.688 ms
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nCells), [&](const tbb::blocked_range<IDType>& r) 
    {
        // tbb::blocked_range<IDType> r(0, nCells);
        for (IDType cid = r.begin(); cid != r.end(); ++cid) {
            const auto& ce = cellEdges[cid];
            for (int f = 0; f < 4; ++f) {
                IDType eids[3] = {
                    AbsID(ce[AbsID(TetFacesByEdge[f][0])]),
                    AbsID(ce[AbsID(TetFacesByEdge[f][1])]),
                    AbsID(ce[AbsID(TetFacesByEdge[f][2])])
                };

                // std::sort(eids, eids + 3);
                if (eids[1] < eids[0]) std::swap(eids[0], eids[1]);
                if (eids[2] < eids[1]) std::swap(eids[1], eids[2]);
                if (eids[1] < eids[0]) std::swap(eids[0], eids[1]);

                IDType e0 = eids[0];
                IDType pos = faceCursorAtomic[e0].fetch_add(1, std::memory_order_relaxed);
                // IDType pos = faceCursor[e0]++;
                faceEmits[pos] = {
                    eids[1], eids[2],
                    cid,
                    static_cast<uint8_t>(f)
                };
                // std::cout << "face emit at " << pos << ": e0=" << e0 << " e1=" << eids[1]  << " e2=" << eids[2] << " cell=" << cid << " localFace =" << f << "\n";
            }
        }
    });

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build face phase emit pass pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {
        for (IDType i = 0; i < nEdges; ++i) {
            auto pos0 = faceOffset[i];
            auto pos1 = faceOffset[i + 1];
            for (IDType j = pos0; j < pos1; ++j) {
                const auto& fe = faceEmits[j];
                std::cout << "faceEmits[" << j << "]: e0=" << i << " e1=" << fe.e1  << " e2=" << fe.e2 << " cell=" << fe.cell << " localFace =" << (int)fe.localFace 
                << " e0=<" << edges[i][0] << "," << edges[i][1] << "> "
                << " e1=<" << edges[fe.e1][0] << "," << edges[fe.e1][1] << "> "
                << " e2=<" << edges[fe.e2][0] << "," << edges[fe.e2][1] << "> "
                << "\n";
            }
        }
    }

    start = std::chrono::high_resolution_clock::now();

    // ---- Local sort + dedup + compact
    std::vector<IDType> compactFaceCount(nEdges, 0);
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nEdges), [&](const tbb::blocked_range<IDType>& r) {
        // for (IDType e0 = 0; e0 < nEdges; ++e0) {
        // std::cout << "edge count: " << r.size() << " \n";
        for (IDType e0 = r.begin(); e0 != r.end(); ++e0) {
            IDType begin = faceOffset[e0];
            IDType end   = faceOffset[e0 + 1];
            if (begin == end) continue;

            // std::cout << "face count: " << (end - begin) << " \n";

            // local sort of bucket: dominant is compare count, not traffic of element size
            auto* ptr = &faceEmits[begin];
            std::sort(ptr, ptr + (end - begin), [](const FaceEmit& a, const FaceEmit& b) {
                return (a.e1 < b.e1) || (a.e1 == b.e1 && a.e2 < b.e2);
                // return (a.e1 < b.e1);
                // return std::tie(a.e1, a.e2) < std::tie(b.e1, b.e2);
            });

            // local count without compact of bucket
            IDType write = begin;
            for (IDType i = begin; i < end; ++i) {
                if (i == begin || faceEmits[i].e1 != faceEmits[i - 1].e1 || faceEmits[i].e2 != faceEmits[i - 1].e2) {
                    write++;
                    // faceEmits[write++] = faceEmits[i];
                    // faces.push_back({ e0, faceEmits[i].e1, faceEmits[i].e2 }); // this cannot parallelize
                }
            }
            compactFaceCount[e0] = write - begin;  // new size of this bucket after compact

            // IDType fid = static_cast<IDType>(faces.size()) - (write - begin);
            // for (IDType i = begin; i < write; ++i, ++fid) {
            //     const auto& fe = faceEmits[i];

            //     // orientation (parity of edge signs)
            //     int neg = 0;
            //     for (int k = 0; k < 3; ++k)
            //         if (cellEdges[fe.cell][TetFacesByEdge[fe.localFace][k]] < 0)
            //             neg++;

            //     cells[fe.cell][fe.localFace] =
            //         (neg & 1) ? (-fid - 1) : fid;
            // }
        }
    });

    std::vector<IDType> compactFaceOffset;
    fastVectorResize(compactFaceOffset, nEdges + 1);
    compactFaceOffset[0] = 0;
    std::inclusive_scan(std::execution::par, compactFaceCount.begin(), compactFaceCount.end(), compactFaceOffset.begin() + 1);

    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build face phase local sort-count pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {
        // compactEdgeCount
        for (IDType i = 0; i < nEdges; ++i) {
            std::cout << "edge " << i << " compacted face count: " << compactFaceCount[i] << "\n";
        }

        // compactEdgeOffset
        for (IDType i = 0; i <= nEdges; ++i) {
            std::cout << "compactFaceOffset[" << i << "] = " << compactFaceOffset[i] << "\n";
        }

        for (IDType i = 0; i < nEdges; ++i) {
            auto pos0 = faceOffset[i];
            auto pos1 = faceOffset[i + 1];
            //auto count = compactFaceCount[i];
            for (IDType j = pos0; j < pos1; ++j) {
                const auto& fe = faceEmits[j];
                std::cout << "faceEmits[" << j << "]: e0=" << i << " e1=" << fe.e1 << " e2=" << fe.e2 << " cell=" << fe.cell << " localFace=" << (int)fe.localFace << "\n";
            }
        }
    }

    // ---- gather phase: fid assignment
    start = std::chrono::high_resolution_clock::now();

    const IDType nFaces = compactFaceOffset[nEdges];
    fastVectorResize(faces, nFaces);

    // 119.927 ms
    tbb::parallel_for(tbb::blocked_range<IDType>(0, nEdges), [&](const tbb::blocked_range<IDType>& r) {
        for (IDType e0 = r.begin(); e0 != r.end(); ++e0) {

            // scan without compact
            IDType begin = faceOffset[e0];
            IDType end   = faceOffset[e0 + 1];
            if (begin == end) continue;

            // 
            IDType fidBase = compactFaceOffset[e0];
            IDType fid = fidBase - 1; // current fid - 1
            int negOfFace;
            for (IDType i = begin; i < end; ++i) {
                const FaceEmit& fe = faceEmits[i];

                // ---- build global face list
                if (i == begin || fe.e1 != faceEmits[i - 1].e1 || fe.e2 != faceEmits[i - 1].e2) {
                    fid++;

                    // wrong, this is not face, only ordered edge triplet
                    // it is key of face, not face itself
                    // faces[fid] = { e0, fe.e1, fe.e2 };

                    // CORRECT: take orientation from the first cell that uses this face

                    // cellEdges: local edge id to global edge id, with local sign
                    // TetFacesByEdge: local face id to local edge ids, with local sign
                    const auto& ce = cellEdges[fe.cell];
                    IDType leid0 = TetFacesByEdge[fe.localFace][0];
                    IDType leid1 = TetFacesByEdge[fe.localFace][1];
                    IDType leid2 = TetFacesByEdge[fe.localFace][2];
                    IDType geid0 = ce[AbsID(leid0)];
                    IDType geid1 = ce[AbsID(leid1)];
                    IDType geid2 = ce[AbsID(leid2)];
                    if (leid0 < 0) geid0 = -geid0 - 1;  // negative sign
                    if (leid1 < 0) geid1 = -geid1 - 1;  // negative sign
                    if (leid2 < 0) geid2 = -geid2 - 1;  // negative sign
                    faces[fid] = { geid0, geid1, geid2 };
                    negOfFace = 0;
                    if (geid0 < 0) negOfFace++;
                    if (geid1 < 0) negOfFace++;
                    if (geid2 < 0) negOfFace++;
                }

                // ---- assign to cells with orientation (should have same number of negative edge signs)
                int neg = 0;
                for (int k = 0; k < 3; ++k) {
                    IDType leid = TetFacesByEdge[fe.localFace][k];
                    IDType geid = cellEdges[fe.cell][AbsID(leid)];
                    if (leid < 0) geid = -geid - 1;  // negative sign
                    if (geid < 0) {
                        neg++;
                    }
                }
                // Parity comparison should be modulo 2
                cells[fe.cell][fe.localFace] = ((neg ^ negOfFace) & 1) ? (-fid - 1) : fid;
            }
        }
    });


    duration = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::high_resolution_clock::now() - start).count();
    if (verbose) {
        std::cout << "\n\n build face phase compact and fid assign pass! time:  " << duration / 1000.0 << " ms\n";
    }

    if constexpr (debug_log) {
        for (IDType i = 0; i < nFaces; ++i) {
            const auto& f = faces[i];
            std::cout << "face " << i << ": "
            << "e0=" << f[0] << " "
            << "\te1=" << f[1] << " "
            << "\te2=" << f[2] << " "
            << "\te[" << f[0] << "]=<" 
            << edges[AbsID(f[0])][f[0] < 0 ? 1 : 0] << "," 
            << edges[AbsID(f[0])][f[0] < 0 ? 0 : 1] << "> "
            << " \te[" << f[1] << "]=<" 
            << edges[AbsID(f[1])][f[1] < 0 ? 1 : 0] << "," 
            << edges[AbsID(f[1])][f[1] < 0 ? 0 : 1] << "> "
            << " \te[" << f[2] << "]=<" 
            << edges[AbsID(f[2])][f[2] < 0 ? 1 : 0] << "," 
            << edges[AbsID(f[2])][f[2] < 0 ? 0 : 1] << "> "
            << "\n";
        }

        for (IDType cid = 0; cid < nCells; ++cid) {
            const auto& cell = cells[cid];
            std::cout << "cell " << cid << " faces: ";
            for (int e = 0; e < 4; ++e) {
                std::cout << cell[e] << " ";
            }
            std::cout << "\n";
        }
    }

    if (verbose) {
        std::cout << " BuildLink done\n";
        std::cout << "  vertices: " << nVertices << "\n";
        std::cout << "  cells   : " << nCells << "\n";
        std::cout << "  edges   : " << edges.size() << "\n";
        std::cout << "  faces   : " << faces.size() << "\n";
    }

    return;
}

// given cellVertices/cellCells, generate other links
template <typename IDType, typename ValueType>
void DFiseBuilderBase<IDType, ValueType>::BuildLinkFromNeighbors(bool verbose) {
    // scan cell to generate face id, and cells array
    // scan face to generate edge id, and faces array


    /////////////////////////////////////////////////////////////////////////////////////////
    // we use STS"scan then scatter" pattern.
    // ie. one big alg split to many pass.
    // counting pass,  count number per bucket, 
    // perfix pass,  count bucket offset in CSR data structure.
    // scatter pass,  emit data to each bucket.
    // local sort pass, parallel local sort each bucket, and count compact size.
    // compact pass, prefix compact size to offset, offset is baseid of each bucket
    // gather pass, assign global id, and fill other data structure.
    //
    //
    // the overall phase:
    //
    // 1. scan cell to generate face id and cells array.
    // 2. scan face to generate edge id and faces array, and edges array.
    //
    //
    // scan cell phase, the bucket key is cell:
    // 1. define cellFaces init with -1.
    // 2. for each cell, for each face,  
    // if neighbor cell is smaller than me, ignore
    // if neighbor cell is bigger than me, write the cellid 
    // 3. count cell faces for each cell.
    // 4. prefix scan to get offset.
    // 5. fill cellFaces with cell id for element not -1
    // 6. generate faceCells array with elment <cell, i>
    // 7. fill cellFaces with cell id for elment is -1,  just get from mirror face.
    // now we get cellFaces and this is cells array what we want.
    //
    // scan face phase, since we have no face-face neighbors. 
    // we can not use face as bucket key. now, we use vertex key as bucket.
    // since we not know neighbor face, so we also not know shared edge generated by who.
    // we just generate multiple times for same edge. so we cannot avoid local bucket sort.
    //
    // 1. faceCells array, we can generate faceVertices array.
    // 2. count per vertex edge count, with edge small vertex id.
    // 3. prefix scan per vertex offset.
    // 4. scatter edge to each bucket.
    // 5. local sort,  and compactCount.
    // 6. prefix scan compactOffset.  the compactOffset is baseid
    // 7. generate faces, and edges.
    // 
    // now we finish all job.

    // comments:
    // for first phase, since each cell has fix number of face. and at each cell, we can get mirror face
    // so we can decide compact during generate. so we no need local sort.
    // 
    // second phase, we cannot get mirror edges, we have to compact in another phase, so local sort is need?
    // i.e. we have no full local knowledge
    /////////////////////////////////////////////////////////////////////////////////////////

}


template <typename IDType, typename ValueType>
void DFiseBuilderBase<IDType, ValueType>::Test() {
}

template struct DFiseBuilderBase<int32_t, double>;
template struct DFiseBuilderBase<int64_t, double>;
template struct DFiseBuilderBase<int32_t, float>;
template struct DFiseBuilderBase<int64_t, float>;

} // namespace