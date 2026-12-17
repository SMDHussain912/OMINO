import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Category, Product } from "@omino/shared";
import { FloatingCartBar } from "@/components/FloatingCartBar";
import { ProductCard } from "@/components/ProductCard";
import { useOmino } from "@/context/OminoContext";
import { api } from "@/lib/api";

export default function BrowseScreen() {
  const { home, favorites } = useOmino();
  const params = useLocalSearchParams<{ categoryId?: string }>();
  const [query, setQuery] = useState("");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [subcategories, setSubcategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedProducts, setSavedProducts] = useState<Product[]>([]);
  const [savedBusy, setSavedBusy] = useState(false);

  useEffect(() => {
    if (params.categoryId) {
      setSelectedCatId(params.categoryId);
      setQuery("");
    }
  }, [params.categoryId]);

  useEffect(() => {
    if (!selectedCatId && home?.categories.length) {
      setSelectedCatId(home.categories[0].id);
    }
  }, [home, selectedCatId]);

  useEffect(() => {
    let active = true;
    const q = query.trim();
    setLoadError(null);

    if (q) {
      setBusy(true);
      const timer = setTimeout(async () => {
        try {
          const res = await api.search(q);
          if (!active) return;
          setProducts(res.products);
          setSubcategories([]);
        } catch {
          if (!active) return;
          setProducts([]);
          setSubcategories([]);
          setLoadError("Search is temporarily unavailable. Check your connection and try again.");
        } finally {
          if (active) setBusy(false);
        }
      }, 220);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }

    if (!selectedCatId) {
      setProducts([]);
      setSubcategories([]);
      setBusy(false);
      return () => { active = false; };
    }

    setBusy(true);
    api
      .categoryProducts(selectedCatId)
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setSubcategories(res.category.children ?? []);
      })
      .catch(() => {
        if (!active) return;
        setProducts([]);
        setSubcategories([]);
        setLoadError("Couldn't load this category. Check your connection and try again.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [query, selectedCatId]);

  useEffect(() => {
    let active = true;
    if (!showSavedOnly || favorites.length === 0) {
      setSavedProducts([]);
      setSavedBusy(false);
      return () => { active = false; };
    }

    setSavedBusy(true);
    Promise.all(
      favorites.map(async (id) => {
        try {
          const result = await api.product(id);
          return result.product;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        if (active) {
          setSavedProducts(
            results.filter((product): product is Product => product !== null),
          );
        }
      })
      .finally(() => {
        if (active) setSavedBusy(false);
      });

    return () => { active = false; };
  }, [favorites, showSavedOnly]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.searchBar}>
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            if (t.trim()) setShowSavedOnly(false);
          }}
          placeholder='Search "milk", "paneer", "atta"...'
          style={styles.searchInput}
        />
        <Pressable
          onPress={() => setShowSavedOnly((v) => !v)}
          style={[styles.savedChip, showSavedOnly && styles.savedChipActive]}
        >
          <Text
            style={[
              styles.savedChipText,
              showSavedOnly && styles.savedChipTextActive,
            ]}
          >
            ♥ Saved ({favorites.length})
          </Text>
        </Pressable>
      </View>

      {showSavedOnly ? (
        <ScrollView contentContainerStyle={styles.gridContent}>
          {savedBusy ? (
            <ActivityIndicator size="large" color="#0C831F" style={{ marginTop: 32 }} />
          ) : savedProducts.length === 0 ? (
            <Text style={styles.empty}>
              {favorites.length > 0 ? "Some saved products could not be loaded. Try again shortly." : "Tap ♡ on any product to save it here."}
            </Text>
          ) : (
            <View style={styles.grid}>
              {savedProducts.map((product) => (
                <ProductCard key={product.id} product={product} compact />
              ))}
            </View>
          )}
        </ScrollView>
      ) : query.trim() ? (
        <ScrollView contentContainerStyle={styles.gridContent}>
          {busy ? (
            <ActivityIndicator
              size="large"
              color="#0C831F"
              style={{ marginTop: 32 }}
            />
          ) : products.length === 0 ? (
            <Text style={styles.empty}>{loadError ?? "No products found."}</Text>
          ) : (
            <View style={styles.grid}>
              {products.map((product) => (
                <ProductCard key={product.id} product={product} compact />
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <View style={styles.splitPane}>
          <ScrollView style={styles.leftRail}>
            {home?.categories.map((cat) => {
              const active =
                selectedCatId === cat.id ||
                cat.children?.some((c) => c.id === selectedCatId);
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCatId(cat.id)}
                  style={[styles.railItem, active && styles.railItemActive]}
                >
                  <View
                    style={[styles.railIcon, { backgroundColor: cat.tint }]}
                  >
                    <Text style={{ fontSize: 20 }}>{cat.emoji}</Text>
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[styles.railText, active && styles.railTextActive]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.rightPane}>
            {subcategories.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.subTabs}
                style={{ maxHeight: 44 }}
              >
                {subcategories.map((sub) => (
                  <Pressable
                    key={sub.id}
                    onPress={() => setSelectedCatId(sub.id)}
                    style={[
                      styles.subTab,
                      selectedCatId === sub.id && styles.subTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        selectedCatId === sub.id && styles.subTabTextActive,
                      ]}
                    >
                      {sub.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}

            <ScrollView contentContainerStyle={styles.gridContent}>
              {busy ? (
                <ActivityIndicator
                  size="large"
                  color="#0C831F"
                  style={{ marginTop: 32 }}
                />
              ) : products.length === 0 ? (
                <Text style={styles.empty}>No products found.</Text>
              ) : (
                <View style={styles.grid}>
                  {products.map((product) => (
                    <ProductCard key={product.id} product={product} compact />
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      <FloatingCartBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f4f4f5",
  },
  searchInput: {
    flex: 1,
    backgroundColor: "#F8F8F8",
    borderWidth: 1,
    borderColor: "#E8E8E8",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  savedChip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E8E8E8",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  savedChipActive: {
    borderColor: "#e11d48",
    backgroundColor: "#fff1f2",
  },
  savedChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3f3f46",
  },
  savedChipTextActive: {
    color: "#e11d48",
  },
  splitPane: {
    flex: 1,
    flexDirection: "row",
  },
  leftRail: {
    width: 86,
    maxWidth: 86,
    borderRightWidth: 1,
    borderRightColor: "#f4f4f5",
    backgroundColor: "#fafafa",
  },
  railItem: {
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 6,
    gap: 5,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
  },
  railItemActive: {
    backgroundColor: "#EBF8EE",
    borderLeftColor: "#0C831F",
  },
  railIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  railText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#52525b",
    textAlign: "center",
  },
  railTextActive: {
    color: "#0C831F",
    fontWeight: "800",
  },
  rightPane: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  subTabs: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
    alignItems: "center",
  },
  subTab: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  subTabActive: {
    borderColor: "#0C831F",
    backgroundColor: "#F7FFF9",
  },
  subTabText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3f3f46",
  },
  subTabTextActive: {
    color: "#0C831F",
    fontWeight: "800",
  },
  gridContent: {
    padding: 10,
    paddingBottom: 140,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  empty: {
    textAlign: "center",
    marginTop: 40,
    color: "#71717a",
    fontSize: 14,
  },
});
