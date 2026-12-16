// TELA DE PERGUNTA DE MÚLTIPLA ESCOLHA (a tela onde o usuário responde a pergunta de múltipla escolha)
import { Button } from "@/components/button";
import { Pergunta } from "@/database/perguntas";
import { useTema } from "@/contexts/tema";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type MultiplaEscolhaProps = {
  pergunta: Pergunta;
  onResponder: (indiceEscolhido: number) => void | Promise<void>;
  isLast?: boolean;
};

export function MultiplaEscolha({
  pergunta,
  onResponder,
  isLast,
}: MultiplaEscolhaProps) {
  const { cores, escuro } = useTema();
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [respondido, setRespondido] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const handleEscolha = (indice: number) => {
    if (respondido || confirmando) return;
    setSelecionado(indice);
    setRespondido(true);
  };

  const confirmar = async () => {
    if (selecionado === null || confirmando) return;
    setConfirmando(true);
    try {
      await onResponder(selecionado);
    } finally {
      setConfirmando(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.enunciado, { color: cores.destaque }]}>
        {pergunta.enunciado}
      </Text>

      {pergunta.alternativas.map((alternativa, indice) => {
        const marcado = respondido && selecionado === indice;
        const acertou = marcado && selecionado === pergunta.respostaCorreta;

        const containerDynamicStyle = {
          backgroundColor: marcado
            ? acertou
              ? "#E6F9EA"
              : "#FFECEC"
            : cores.superficieSuave,
          borderColor: marcado
            ? acertou
              ? "#008000"
              : "#FF0000"
            : "transparent",
          borderWidth: marcado ? 2 : 0,
        } as const;

        const textoStyle = {
          color: marcado
            ? acertou
              ? escuro
                ? "#85D99A"
                : "#006400"
              : escuro
                ? "#FF9292"
                : "#CC0000"
            : cores.destaque,
        } as const;

        return (
          <TouchableOpacity
            key={indice}
            style={[styles.alternativa, containerDynamicStyle]}
            onPress={() => handleEscolha(indice)}
            activeOpacity={0.8}
            disabled={respondido || confirmando}
          >
            <Text style={[styles.textoAlternativa, textoStyle]}>
              {alternativa}
            </Text>
          </TouchableOpacity>
        );
      })}

      {respondido && (
        <View style={{ marginTop: 8 }}>
          <Button
            label={
              confirmando
                ? "Aguarde..."
                : isLast
                  ? "Finalizar"
                  : "Próxima"
            }
            onPress={confirmar}
            disabled={confirmando}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  enunciado: {
    color: "#2400FF",
    fontSize: 18,
    fontFamily: "Baloo2_700Bold",
    marginBottom: 8,
  },
  alternativa: {
    backgroundColor: "#F2F2F2",
    borderRadius: 16,
    padding: 16,
  },
  textoAlternativa: {
    color: "#2400FF",
    fontSize: 15,
    fontFamily: "Baloo2_400Regular",
  },
});
