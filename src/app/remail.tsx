//TELA DE RECUPERAÇÃO DE EMAIL (o usuário informa email e código de recuperação)
import { useTema } from "@/contexts/tema";
import { iniciarRedefinicaoSenha } from "@/database/db";
import { aviso } from "@/utils/aviso";
import { emailValido, normalizarEmail } from "@/utils/validacao";
import { Link, router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import {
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

export default function RecuperarEmail() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [verificando, setVerificando] = useState(false);

  const verificarEmail = async () => {
    if (verificando) return;
    try {
      if (!email.trim() || !codigo.trim()) {
        return aviso("Recuperar senha", "Digite seu email e o código de recuperação");
      }

      const emailNormalizado = normalizarEmail(email);
      if (!emailValido(emailNormalizado)) {
        aviso("Email", "Use um email válido");
        return;
      }

      setVerificando(true);
      const token = await iniciarRedefinicaoSenha(db, emailNormalizado, codigo);
      if (!token) {
        aviso(
          "Recuperar senha",
          "Não foi possível validar os dados informados. Confira o email e o código de recuperação.",
        );
        return;
      }

      router.push({
        pathname: "/rsenha",
        params: { token },
      });
    } catch (erro) {
      aviso(
        "Erro",
        erro instanceof Error
          ? erro.message
          : "Não foi possível verificar os dados.",
      );
    } finally {
      setVerificando(false);
    }
  };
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
          <View style={styles.header}>
            <Text style={[styles.title, { color: cores.destaque }]}>
              Recuperar senha
            </Text>
          </View>

          <Text style={[styles.subtitle, { color: cores.textoSecundario }]}>
            Diga-nos o email usado na sua conta e o código de recuperação que
            você guardou no cadastro
          </Text>

          <View style={styles.form}>
            <Text style={[styles.label, { color: cores.textoSecundario }]}>
              Email:
            </Text>
            <Input
              placeholder="seuemail@exemplo.com"
              placeholderTextColor="#B0B0B8"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={[styles.label, { color: cores.textoSecundario }]}>
              Código de recuperação:
            </Text>
            <Input
              placeholder="XXXX-XXXX-XXXX-XXXX"
              placeholderTextColor="#B0B0B8"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={19}
              value={codigo}
              onChangeText={setCodigo}
            />

            <Button
              label={verificando ? "Verificando..." : "Continuar"}
              onPress={verificarEmail}
              disabled={verificando}
            />
          </View>

          <Text style={[styles.footerText, { color: cores.textoSecundario }]}>
            Lembrou?{" "}
            <Link
              href="/login"
              style={[styles.footerLink, { color: cores.destaque }]}
            >
              Volte aqui!
            </Link>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
//css da tela
const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  header: {
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontFamily: "Baloo2_700Bold",
    opacity: 0.9,
    marginLeft: 7,
  },
  subtitle: {
    fontSize: 20,
    marginBottom: 24,
    fontFamily: "Baloo2_400Regular",
    opacity: 0.6,
    marginLeft: 7,
  },
  form: {
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontFamily: "600",
    opacity: 0.8,
    marginLeft: 9,
  },
  footerText: {
    textAlign: "center",
    marginTop: 16,
  },
  footerLink: {
    fontWeight: "700",
  },
});
