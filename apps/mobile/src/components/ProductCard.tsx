import { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { discountPercent, formatInr, type Product } from "@omino/shared";
import { useOmino } from "@/context/OminoContext";
import { api } from "@/lib/api";

export function ProductCard({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const { getQty, setItemQty, isFavorite, toggleFavorite } = useOmino();
  const [detailOpen, setDetailOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState<Product>(product);
  const [variants, setVariants] = useState<Product["variants"]>(undefined);

  useEffect(() => {
    setActiveProduct(product);
  }, [product]);

  useEffect(() => {
    if (!detailOpen) return;
    let mounted = true;
    api
      .product(activeProduct.id)
      .then((res) => {
        if (mounted) setVariants(res.product.variants);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [detailOpen, activeProduct.id]);

  const qty = getQty(product.id);
  const activeQty = getQty(activeProduct.id);
  const fav = isFavorite(product.id);
  const discount = discountPercent(product.pricePaise, product.mrpPaise);
  const qtyScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (qty === 0) return;
    qtyScale.setValue(0.88);
    Animated.spring(qtyScale, {
      toValue: 1,
      friction: 5,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [qty, qtyScale]);

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      {discount > 0 && (
        <View style={styles.discountBadge}>
          <Text style={styles.discountText}>{discount}% OFF</Text>
        </View>
      )}

      <Pressable
        onPress={() => toggleFavorite(product.id)}
        style={styles.favBtn}
      >
        <Text style={[styles.favText, fav && styles.favTextActive]}>
          {fav ? "♥" : "♡"}
        </Text>
      </Pressable>

      <Pressable onPress={() => setDetailOpen(true)}>
        <View
          style={[
            styles.artwork,
            compact && styles.artworkCompact,
            { backgroundColor: product.tint },
          ]}
        >
          <Text style={styles.emoji}>{product.emoji}</Text>
        </View>

        <View style={styles.etaRow}>
          <View style={styles.etaPill}>
            <Text style={styles.eta}>⏱ 10 MINS</Text>
          </View>
          {product.inStock && product.stock <= 5 && (
            <Text style={styles.lowStock}>Only {product.stock}</Text>
          )}
        </View>

        <Text numberOfLines={2} style={styles.name}>
          {product.name}
        </Text>
        <Text style={styles.meta}>{product.unit}</Text>
      </Pressable>

      <View style={styles.footer}>
        <View>
          <Text style={styles.price}>{formatInr(product.pricePaise)}</Text>
          {product.mrpPaise > product.pricePaise && (
            <Text style={styles.mrp}>{formatInr(product.mrpPaise)}</Text>
          )}
        </View>

        {!product.inStock ? (
          <View style={styles.oosBadge}>
            <Text style={styles.oosText}>Out</Text>
          </View>
        ) : qty === 0 ? (
          <Pressable
            onPress={() => setItemQty(product.id, 1).catch(() => undefined)}
            style={styles.addBtn}
          >
            <Text style={styles.addBtnText}>ADD</Text>
          </Pressable>
        ) : (
          <Animated.View
            style={[styles.stepper, { transform: [{ scale: qtyScale }] }]}
          >
            <Pressable
              onPress={() =>
                setItemQty(product.id, qty - 1).catch(() => undefined)
              }
              style={styles.stepBtn}
            >
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.qtyText}>{qty}</Text>
            <Pressable
              onPress={() =>
                setItemQty(product.id, qty + 1).catch(() => undefined)
              }
              style={styles.stepBtn}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>

      <Modal
        visible={detailOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View
              style={[styles.modalHero, { backgroundColor: activeProduct.tint }]}
            >
              <Pressable
                onPress={() => setDetailOpen(false)}
                style={styles.modalClose}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
              <Text style={{ fontSize: 64 }}>{activeProduct.emoji}</Text>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.modalCat}>
                {activeProduct.categoryName} · 10 mins
              </Text>
              <Text style={styles.modalTitle}>{activeProduct.name}</Text>
              <Text style={styles.modalMeta}>
                {activeProduct.brand} · {activeProduct.unit}
              </Text>
              <Text style={styles.modalDesc}>{activeProduct.description}</Text>

              {variants && variants.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, marginTop: 8 }}
                >
                  {variants.map((v) => {
                    const selected = v.id === activeProduct.id;
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => {
                          if (selected) return;
                          api
                            .product(v.id)
                            .then((res) => setActiveProduct(res.product))
                            .catch(() => undefined);
                        }}
                        style={[
                          styles.variantChip,
                          selected && styles.variantChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.variantText,
                            selected && styles.variantTextActive,
                          ]}
                        >
                          {v.unit} · {formatInr(v.pricePaise)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              <View style={styles.modalFooter}>
                <View>
                  <Text style={styles.modalPrice}>
                    {formatInr(activeProduct.pricePaise)}
                  </Text>
                  {activeProduct.mrpPaise > activeProduct.pricePaise && (
                    <Text style={styles.mrp}>
                      MRP {formatInr(activeProduct.mrpPaise)}
                    </Text>
                  )}
                </View>

                {!activeProduct.inStock ? (
                  <View style={styles.oosBadge}>
                    <Text style={styles.oosText}>Out of stock</Text>
                  </View>
                ) : activeQty === 0 ? (
                  <Pressable
                    onPress={() =>
                      setItemQty(activeProduct.id, 1).catch(() => undefined)
                    }
                    style={styles.modalAddBtn}
                  >
                    <Text style={styles.modalAddText}>Add to Cart</Text>
                  </Pressable>
                ) : (
                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() =>
                        setItemQty(activeProduct.id, activeQty - 1).catch(
                          () => undefined,
                        )
                      }
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepText}>−</Text>
                    </Pressable>
                    <Text style={styles.qtyText}>{activeQty}</Text>
                    <Pressable
                      onPress={() =>
                        setItemQty(activeProduct.id, activeQty + 1).catch(
                          () => undefined,
                        )
                      }
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepText}>+</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 156,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8E5F2",
    backgroundColor: "#ffffff",
    padding: 10,
    justifyContent: "space-between",
    shadowColor: "#251D63",
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardCompact: {
    width: "48%",
  },
  discountBadge: {
    position: "absolute",
    top: 0,
    left: 10,
    zIndex: 2,
    backgroundColor: "#2563EB",
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  discountText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "800",
  },
  favBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  favText: {
    fontSize: 13,
    color: "#a1a1aa",
  },
  favTextActive: {
    color: "#e11d48",
  },
  artwork: {
    height: 94,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  artworkCompact: {
    height: 82,
  },
  emoji: {
    fontSize: 38,
  },
  etaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 7,
  },
  etaPill: {
    alignSelf: "flex-start",
    backgroundColor: "#F8F8F8",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  lowStock: {
    fontSize: 9,
    fontWeight: "700",
    color: "#d97706",
  },
  eta: {
    fontSize: 9,
    fontWeight: "800",
    color: "#363636",
    letterSpacing: 0.3,
  },
  name: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "600",
    color: "#1F1F1F",
    minHeight: 34,
  },
  meta: {
    marginTop: 2,
    fontSize: 11,
    color: "#666666",
  },
  footer: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  price: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1F1F1F",
  },
  mrp: {
    fontSize: 11,
    color: "#888888",
    textDecorationLine: "line-through",
  },
  oosBadge: {
    borderRadius: 6,
    backgroundColor: "#f4f4f5",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  oosText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#71717a",
  },
  addBtn: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#6554D9",
    backgroundColor: "#EFEDFF",
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#6554D9",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 6,
    backgroundColor: "#6554D9",
  },
  stepBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  stepText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  qtyText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
    minWidth: 16,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  modalHero: {
    height: 180,
    alignItems: "center",
    justifyContent: "center",
  },
  modalClose: {
    position: "absolute",
    top: 14,
    right: 14,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modalCloseText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1F1F1F",
  },
  modalBody: {
    padding: 20,
    gap: 6,
  },
  modalCat: {
    fontSize: 11,
    fontWeight: "800",
    color: "#6554D9",
    textTransform: "uppercase",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F1F1F",
  },
  modalMeta: {
    fontSize: 13,
    color: "#666666",
  },
  modalDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: "#444444",
    marginTop: 6,
  },
  modalFooter: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#f4f4f5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalPrice: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1F1F1F",
  },
  modalAddBtn: {
    backgroundColor: "#6554D9",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  modalAddText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },
  variantChip: {
    borderWidth: 1,
    borderColor: "#e4e4e7",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#ffffff",
  },
  variantChipActive: {
    borderColor: "#6554D9",
    backgroundColor: "#EFEDFF",
  },
  variantText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#3f3f46",
  },
  variantTextActive: {
    color: "#6554D9",
  },
});
