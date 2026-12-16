// TELA DE ATIVIDADE (perguntas de múltipla escolha)
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { MultiplaEscolha } from "@/components/multipla-escolha";
import { useTema } from "@/contexts/tema";
import { getUsuarioLogadoId, salvarNivel } from "@/database/db";
import {
  perguntasAvancado,
  perguntasIntermediario,
} from "@/database/perguntas";
import { aviso } from "@/utils/aviso";

// nota de porcentagem mínima pra ser aprovado
const NOTA_MINIMA = 60;

export default function Atividade() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const { nivelPretendido } = useLocalSearchParams<{
    nivelPretendido: "intermediario" | "avancado";
  }>();

  const perguntas =
    nivelPretendido === "avancado"
      ? perguntasAvancado
      : nivelPretendido === "intermediario"
        ? perguntasIntermediario
        : [];

  const [indiceAtual, setIndiceAtual] = useState(0);
  const [acertos, setAcertos] = useState(0);
  const [resultado, setResultado] = useState<null | "passou" | "reprovou">(
    null,
  );
  const [salvandoNivel, setSalvandoNivel] = useState(false);

  const perguntaAtual = perguntas[indiceAtual];
  const ultimaPergunta = indiceAtual === perguntas.length - 1;

  if (perguntas.length === 0) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
        <View style={styles.container}>
          <Text style={[styles.progresso, { color: cores.textoSecundario }]}>
            Nível de avaliação não encontrado.
          </Text>
          <Button
            label="Escolher nível"
            onPress={() => router.replace("/nivel")}
          />
        </View>
      </SafeAreaView>
    );
  }

  const responder = (indiceEscolhido: number) => {
    const acertou = indiceEscolhido === perguntaAtual.respostaCorreta;
    const novosAcertos = acertou ? acertos + 1 : acertos;

    if (ultimaPergunta) {
      const percentual = (novosAcertos / perguntas.length) * 100;
      const passou = percentual >= NOTA_MINIMA;
      setAcertos(novosAcertos);

      if (passou) {
        setResultado("passou");
        return;
      }

      setResultado("reprovou");
      router.replace({ pathname: "/atividadeT" });
      return;
    }

    setAcertos(novosAcertos);
    setIndiceAtual(indiceAtual + 1);
  };

  const irParaPerfil = async () => {
    if (salvandoNivel || !nivelPretendido) return;
    setSalvandoNivel(true);
    try {
      const usuarioId = await getUsuarioLogadoId(db);
      if (!usuarioId) throw new Error("Nenhum usuário está conectado.");
      await salvarNivel(db, usuarioId, nivelPretendido);
      router.replace({ pathname: "/user" });
    } catch (erro) {
      aviso(
        "Erro",
        erro instanceof Error
          ? erro.message
          : "Não foi possível salvar seu nível.",
      );
    } finally {
      setSalvandoNivel(false);
    }
  };

  // componentes da tela
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: cores.fundo }]}>
      <View style={styles.container}>
        {resultado === "passou" ? (
          <View style={{ gap: 12 }}>
            <Text
              style={{
                color: cores.destaque,
                fontSize: 20,
                textAlign: "center",
              }}
            >
              Parabéns você foi aprovado!
            </Text>
            <Text style={{ color: cores.textoSecundario, textAlign: "center" }}>
              Toque abaixo para ir para seu perfil.
            </Text>
            <View style={{ marginTop: 8 }}>
              <Button
                label={salvandoNivel ? "Salvando..." : "Ir para meu perfil"}
                onPress={irParaPerfil}
                disabled={salvandoNivel}
              />
            </View>
          </View>
        ) : (
          <>
            <Text style={[styles.progresso, { color: cores.textoSecundario }]}>
              Pergunta {indiceAtual + 1} de {perguntas.length}
            </Text>

            <MultiplaEscolha
              key={indiceAtual}
              pergunta={perguntaAtual}
              onResponder={responder}
              isLast={ultimaPergunta}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
// css da tela
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffff" },
  container: { flex: 1, justifyContent: "center", padding: 24, gap: 24 },
  progresso: { color: "#A0A0A8", fontSize: 14, textAlign: "center" },
});
