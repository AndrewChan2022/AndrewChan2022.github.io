#pragma once

#include <cstddef>
#include <cstdint>
#include <vector>
#include <array>
#include <limits>

namespace next_gsp {

#ifndef FORCE_INLINE
#   if defined(_MSC_VER)
#       define FORCE_INLINE __forceinline
#   elif defined(__GNUC__) || defined(__clang__)
#       define FORCE_INLINE inline __attribute__((always_inline))
#   else
#       define FORCE_INLINE inline
#   endif
#endif

template<typename V>
void fastVectorResize(V& v, size_t newSize) {
    struct vt { typename V::value_type v; vt() {}};
    static_assert(sizeof(vt[10]) == sizeof(typename V::value_type[10]), "alignment error");
    typedef std::vector<vt, typename std::allocator_traits<typename V::allocator_type>::template rebind_alloc<vt>> V2;
    reinterpret_cast<V2&>(v).resize(newSize);
}

template<typename V>
void fastVectorShrinkToFit(V& v) {
    struct vt { typename V::value_type v; vt() {}};
    static_assert(sizeof(vt[10]) == sizeof(typename V::value_type[10]), "alignment error");
    typedef std::vector<vt, typename std::allocator_traits<typename V::allocator_type>::template rebind_alloc<vt>> V2;
    reinterpret_cast<V2&>(v).shrink_to_fit();   // todo: no effect
}

template <typename IDType, typename ValueType>
struct DFiseBuilderBase {
public:
    using ID = IDType;
    using Value = ValueType;
    const IDType InvalidId = std::numeric_limits<IDType>::max();

    // geometry
    IDType nVertices = 0;
    // std::vector<std::array<ValueType, 3>> vertices;

    // connectivity
    std::vector<std::array<IDType, 4>> cellVertices;       // <vid0 vid1 vid2 vid3>
    std::vector<std::array<IDType, 3>> faceVertices;       // <vid0 vid1 vid2>

    // direct link:  cell -> face, face -> edge, edge -> vertex
    std::vector<std::array<IDType, 2>> edges;       // <vid0 vid1>,  vid0 < vid1
    std::vector<std::array<IDType, 3>> faces;       // <eid0, eid1, eid2>, negative(eid) = -eid - 1 for inverse edge orientation
    std::vector<std::array<IDType, 4>> cells;       // <fid0 fid1 fid2 fid3>, negative(fid) = -fid - 1 for inverse face orientation


    // incident/adjacency link: vertex -> cell, edge -> cell, face -> cell, cell -> cell, 
    //                          vertex -> face, edge -> face, face -> face
    //                          vertex -> edge, edge -> edge
    // we choose:  cell-> cell,  face->cell, vertex -> cell, edge -> cell
    // 

    // vertex-cell, better than vertex-edge/vertex-face
    std::vector<IDType> vertexCellsOffset;
    std::vector<IDType> vertexCells;

    // edge-cell, better than edge-face
    std::vector<IDType> edgeCellsOffset;
    std::vector<IDType> edgeCells;

    std::vector<std::array<IDType, 4>> cellCells; // <cid0 cid1 cid2 cid3>, 0 is opposite to v0, etc
    std::vector<std::array<IDType, 2>> faceCells; // <cid0 cid1> cid 0 for positive orientatoin, cid 1 for negative orientation, if no neighbor, -1

public:
    static void Test();
    // constructors
    DFiseBuilderBase() = default;
    DFiseBuilderBase(IDType nVerts, std::vector<std::array<IDType, 4>> &&tets);

    // build link
    void BuildLink(bool verbose = false);
    void ClearLink();

    void BuildLinkFromNeighbors(bool verbose = false);

protected:

    // force inline
    [[nodiscard]] FORCE_INLINE IDType AbsID(IDType eid) const noexcept {
        return eid >= 0 ? eid : (-eid - 1);
    }
};

// to support inverse orientation, id must be signed integer
extern template struct DFiseBuilderBase<int32_t, double>;
extern template struct DFiseBuilderBase<int64_t, double>;
extern template struct DFiseBuilderBase<int32_t, float>;
extern template struct DFiseBuilderBase<int64_t, float>;

using DFiseBuilder32 = DFiseBuilderBase<int32_t, double>;
using DFiseBuilder64 = DFiseBuilderBase<int64_t, double>;
using DFiseBuilder32f = DFiseBuilderBase<int32_t, float>;
using DFiseBuilder64f = DFiseBuilderBase<int64_t, float>;


}