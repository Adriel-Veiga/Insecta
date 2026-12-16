//TELA DE CADASTRO (a tela onde o usuário cria uma conta)
import { useTema } from "@/contexts/tema";
import { aviso } from "@/utils/aviso";
import {
  gerarCodigoRecuperacao,
  gerarHashSenha,
  senhaValida,
} from "@/utils/senha";
import { criarUsuario } from "@/database/db";
import {
  emailValido,
  normalizarCodigoRecuperacao,
  normalizarEmail,
} from "@/utils/validacao";
import { Link, router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Input } from "@/components/input";

export default function Cadastro() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarsenha, setConfirmarsenha] = useState("");
  const [codigoGerado, setCodigoGerado] = useState<string | null>(null);
  const [cadastrando, setCadastrando] = useState(false);

  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  // esse fluxo garante que a conta só seja gravada quando todos os dados estiverem válidos
  const cadastrar = async () => {
    if (cadastrando) return;
    try {
      if (!nome.trim() || !email.trim() || !senha) {
        return aviso("Cadastro", "Preencha todos os campos para se cadastrar");
      }
      const emailNormalizado = normalizarEmail(email);
      if (!emailValido(emailNormalizado)) {
        aviso("Email", "Use um email válido");
        return;
      }

      if (!senhaValida(senha)) {
        aviso(
          "Senha",
          "A senha precisa ter 8 caracteres, letras maiúsculas e minúsculas, números e caracteres especiais",
        );
        return;
      }

      if (senha !== confirmarsenha) {
        aviso("Senha", "As senhas não coincidem");
        return;
      }

      setCadastrando(true);
      const codigoRecuperacao = await gerarCodigoRecuperacao();
      const [senhaHash, codigoRecuperacaoHash] = await Promise.all([
        gerarHashSenha(senha),
        gerarHashSenha(normalizarCodigoRecuperacao(codigoRecuperacao)),
      ]);
      await criarUsuario(db, {
        nome,
        email: emailNormalizado,
        senhaHash,
        codigoRecuperacaoHash,
      });

      setCodigoGerado(codigoRecuperacao);
      setSenha("");
      setConfirmarsenha("");
    } catch (erro) {
      aviso(
        "Erro",
        erro instanceof Error ? erro.message : "Não foi possível cadastrar.",
      );
    } finally {
      setCadastrando(false);
    }
  };

  if (codigoGerado) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
        <View style={styles.scrollContent}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: cores.destaque }]}>
              Conta criada!
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: cores.textoSecundario }]}>
            Guarde este código de recuperação em um lugar seguro. Ele será
            necessário se você esquecer sua senha.
          </Text>
          <View
            style={[
              styles.codigoCard,
              { backgroundColor: cores.superficieSuave },
            ]}
          >
            <Text
              selectable
              style={[styles.codigoTexto, { color: cores.destaque }]}
            >
              {codigoGerado}
            </Text>
          </View>
          <Button
            label="Ir para o login"
            onPress={() => router.replace("/login")}
          />
        </View>
      </SafeAreaView>
    );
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
          <View style={styles.header}>
            <Text style={[styles.title, { color: cores.destaque }]}>
              Cadastre-se!
            </Text>
          </View>

          <Text style={[styles.subtitle, { color: cores.textoSecundario }]}>
            Crie uma conta para começar a aprender!
          </Text>

          <View style={styles.form}>
            <Text style={[styles.label, { color: cores.textoSecundario }]}>
              Nome:
            </Text>
            <Input
              placeholder="Seu nome"
              placeholderTextColor="#B0B0B8"
              value={nome}
              onChangeText={setNome}
            />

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
              Senha:
            </Text>
            <View style={styles.inputWithIcon}>
              <Input
                placeholder="#Exemplo123"
                placeholderTextColor="#B0B0B8"
                secureTextEntry={!mostrarSenha}
                value={senha}
                onChangeText={setSenha}
              />
              <TouchableOpacity
                onPress={() => setMostrarSenha(!mostrarSenha)}
                style={styles.eyeButton}
              >
                <Image
                  source={
                    mostrarSenha
                      ? require("../assets/Icons/eye.png")
                      : require("../assets/Icons/show.png")
                  }
                  style={styles.eyeIcon}
                />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: cores.textoSecundario }]}>
              Confirmar senha:
            </Text>
            <View style={styles.inputWithIcon}>
              <Input
                placeholder="#Exemplo123"
                placeholderTextColor="#B0B0B8"
                secureTextEntry={!mostrarConfirmar}
                value={confirmarsenha}
                onChangeText={setConfirmarsenha}
              />
              <TouchableOpacity
                onPress={() => setMostrarConfirmar(!mostrarConfirmar)}
                style={styles.eyeButton}
              >
                <Image
                  source={
                    mostrarConfirmar
                      ? require("../assets/Icons/eye.png")
                      : require("../assets/Icons/show.png")
                  }
                  style={styles.eyeIcon}
                />
              </TouchableOpacity>
            </View>

            <Button
              label={cadastrando ? "Cadastrando..." : "Cadastrar"}
              onPress={cadastrar}
              disabled={cadastrando}
            />
          </View>

          <Text style={[styles.footerText, { color: cores.textoSecundario }]}>
            Já tem uma conta?{" "}
            <Link
              href="/login"
              style={[styles.footerLink, { color: cores.destaque }]}
            >
              Clique aqui!
            </Link>
          </Text>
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

  header: {
    marginBottom: 8,
  },

  title: {
    fontSize: 28,
    fontFamily: "Baloo2_700Bold",
    opacity: 0.9,
  },

  subtitle: {
    fontSize: 20,
    marginBottom: 24,
    fontFamily: "Baloo2_400Regular",
    opacity: 0.6,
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

  inputWithIcon: {
    flexDirection: "row",
    alignItems: "center",
  },

  inputInner: {
    flex: 1,
  },

  eyeButton: {
    position: "absolute",
    right: 12,
    padding: 4,
  },

  eyeIcon: {
    width: 20,
    height: 20,
  },

  footerText: {
    textAlign: "center",
  },

  footerLink: {
    fontWeight: "700",
  },

  codigoCard: {
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    alignItems: "center",
  },

  codigoTexto: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 2,
  },
});
