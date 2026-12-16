//TELA DE CONFIRMAÇÃO DE NÍVEL (a tela que aparece depois da escolha do nível, para confirmar a escolha)
import { useTema } from "@/contexts/tema";
import { getUsuarioLogadoId, salvarNivel } from "@/database/db";
import { aviso } from "@/utils/aviso";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/button";

// configuração: a "fonte da verdade" de cada nível
const conteudoPorNivel = {
  iniciante: {
    titulo: "Iniciante",
    texto:
      "Tudo bem começar do zero! Aqui você vai aprender o básico de informática com calma, sem pressa e sem cobrança. Cada passo conta, e a gente constrói essa base juntos.",
    icone: require("../assets/Icons/iniciantem.gif"),
  },
  intermediario: {
    titulo: "Intermediário",
    texto:
      "Você já sabe algumas coisas, só que meio espalhadas, né? A gente vai te ajudar a organizar esse conhecimento, preencher as lacunas e deixar tudo mais sólido.",
    icone: require("../assets/Icons/intermediariom.gif"),
  },
  avancado: {
    titulo: "Avançado",
    texto:
      "Você já tem uma boa bagagem em informática, mas será que sabe o suficiente pra qualquer situação? Chegou a hora de testar seus limites e afiar ainda mais suas habilidades.",
    icone: require("../assets/Icons/avancadom.gif"),
  },
};

export default function NivelConfirmar() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const { nivel, nivelPretendido } = useLocalSearchParams<{
    nivel: keyof typeof conteudoPorNivel;
    nivelPretendido?: string;
  }>();

  const [salvandoNivel, setSalvandoNivel] = useState(false);

  const dados = nivel ? conteudoPorNivel[nivel] : null;

  // Só é "rebaixamento" se veio de uma prova E o resultado foi diferente do pretendido
  const foiRebaixado = nivelPretendido && nivelPretendido !== nivel;

  const confirmar = async () => {
    if (!nivel || salvandoNivel) return;
    setSalvandoNivel(true);
    try {
      const usuarioId = await getUsuarioLogadoId(db);
      if (!usuarioId) throw new Error("Nenhum usuário está conectado.");
      await salvarNivel(db, usuarioId, nivel);
      router.replace("/user");
    } catch {
      aviso("Erro", "Não foi possível salvar seu nível.");
    } finally {
      setSalvandoNivel(false);
    }
  };

  const avancar = () => {
    if (!nivel) return;
    if (nivel === "iniciante") {
      void confirmar();
      return;
    }
    router.push({
      pathname: "/nivel-transicao",
      params: { nivelPretendido: nivel },
    });
  };

  const tentarNovamente = () => {
    router.push("/nivel");
  };
  // componentes da tela
  if (!dados) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
        <View style={styles.container}>
          <Text style={[styles.titulo, { color: cores.destaque }]}>
            Nível não encontrado
          </Text>
          <Link href="/nivel" style={{ color: cores.destaque }}>
            Voltar
          </Link>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
      <View style={styles.container}>
        <View style={[styles.card, { backgroundColor: cores.superficieSuave }]}>
          <View style={styles.cardHeader}>
            <Image source={dados.icone} style={styles.icone} />
            <Text style={[styles.tituloCard, { color: cores.destaque }]}>
              {dados.titulo}
            </Text>
          </View>
          <Text style={[styles.texto, { color: cores.texto }]}>
            {dados.texto}
          </Text>
        </View>

        {foiRebaixado && (
          <View style={styles.cardAviso}>
            <Text style={[styles.textoAviso, { color: cores.texto }]}>
              Você ficou pertinho! Que tal tentar de novo?
            </Text>
          </View>
        )}
        <Button
          label={salvandoNivel ? "Salvando..." : "Avançar"}
          onPress={avancar}
          disabled={salvandoNivel}
        />

        {foiRebaixado ? (
          <Button
            label="Tentar novamente"
            onPress={tentarNovamente}
            style={styles.botaoSecundario}
          />
        ) : (
          <Text style={[styles.footerText, { color: cores.textoSecundario }]}>
            Quer tentar outro nível?{" "}
            <Link
              href="/nivel"
              style={[styles.footerLink, { color: cores.destaque }]}
            >
              Escolher de novo
            </Link>
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}
//css da tela
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffff" },
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  card: {
    backgroundColor: "#F2F2F2",
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  icone: { width: 75, height: 75 },
  tituloCard: {
    color: "#2400FF",
    fontSize: 18,
    fontFamily: "Baloo2_700Bold",
  },
  texto: {
    color: "#2400FF",
    fontSize: 20,
    fontFamily: "Baloo2_400Regular",
    opacity: 0.8,
  },
  titulo: {
    color: "#2400FF",
    fontSize: 25,
    fontFamily: "Baloo2_700Bold",
    textAlign: "center",
  },
  footerText: {
    color: "#A0A0A8",
    textAlign: "center",
  },
  footerLink: {
    color: "#0002CC",
    fontWeight: "700",
  },

  botaoSecundario: {
    backgroundColor: "transparent",
    borderWidth: 2,
    borderColor: "#0002CC",
  },
  cardAviso: {
    backgroundColor: "#FFF4D6",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F0DFA0",
  },
  textoAviso: {
    color: "#8A6D00",
    fontSize: 15,
    fontFamily: "Baloo2_700Bold",
    textAlign: "center",
  },
});
