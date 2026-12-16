//TELA DE APELIDO (a tela que pergunta o apelido do usuário)
import { useTema } from "@/contexts/tema";
import { getUsuarioLogadoId, salvarApelido } from "@/database/db";
import { aviso } from "@/utils/aviso";
import {
  apelidoValido,
  normalizarApelido,
} from "@/utils/validacao";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Input } from "@/components/input";

export default function ApelidoPage() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const [apelido, setApelido] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function continuar() {
    if (salvando) return;
    try {
      const apelidoNormalizado = normalizarApelido(apelido);
      if (!apelidoValido(apelidoNormalizado)) {
        aviso(
          "Apelido",
          "Informe um apelido válido, com até 40 caracteres.",
        );
        return;
      }
      const usuarioId = await getUsuarioLogadoId(db);
      if (!usuarioId) {
        aviso("Apelido", "Entre na sua conta para continuar.");
        return;
      }

      setSalvando(true);
      await salvarApelido(db, usuarioId, apelidoNormalizado);
      router.replace("/nivel-intro");
    } catch (erro) {
      aviso(
        "Erro",
        erro instanceof Error
          ? erro.message
          : "Não foi possível salvar o apelido.",
      );
    } finally {
      setSalvando(false);
    }
  }
  // componentes da tela
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.select({ ios: "padding", android: "height" })}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Image
            source={require("../assets/Joana/JoanaLmi.gif")}
            style={styles.image}
          />
          <View style={styles.container}>
            <Text style={[styles.title, { color: cores.destaque }]}>
              Como podemos te chamar?
            </Text>
            <Text style={[styles.label, { color: cores.textoSecundario }]}>
              Apelido:
            </Text>
            <Input
              placeholder="Seu apelido"
              placeholderTextColor="#B0B0B8"
              autoCapitalize="none"
              maxLength={40}
              onChangeText={setApelido}
              value={apelido}
            />
            <Button
              label={salvando ? "Salvando..." : "Continuar"}
              onPress={continuar}
              disabled={salvando}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
// css da tela
const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },

  image: {
    width: 200,
    height: 200,
    alignSelf: "center",
  },

  header: {
    marginBottom: 8,
  },

  container: {
    gap: 12,
  },

  title: {
    fontSize: 28,
    fontFamily: "Baloo2_700Bold",
    opacity: 0.9,
    marginLeft: 7,
  },

  label: {
    fontSize: 14,
    fontFamily: "600",
    opacity: 0.8,
    marginLeft: 9,
  },
});
