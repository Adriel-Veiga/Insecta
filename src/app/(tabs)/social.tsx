import { Button } from "@/components/button";
import { CabecalhoProgresso } from "@/components/cabecalho-progresso";
import { Input } from "@/components/input";
import { useTema } from "@/contexts/tema";
import {
    aceitarSolicitacaoAmizade,
    carregarRankingSocial,
    enviarSolicitacaoAmizade,
    listarSolicitacoesRecebidas,
    recusarSolicitacaoAmizade,
    type AmigoRanking,
    type SolicitacaoAmizade,
} from "@/database/db";
import { aviso } from "@/utils/aviso";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ALTURA_MAXIMA = 190;

export default function Social() {
  const db = useSQLiteContext();
  const { cores } = useTema();
  const [apelidoAmigo, setApelidoAmigo] = useState("");
  const [ranking, setRanking] = useState<AmigoRanking[]>([]);
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAmizade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [adicionando, setAdicionando] = useState(false);
  const [processandoSolicitacao, setProcessandoSolicitacao] = useState<
    number | null
  >(null);

  const recarregarDados = useCallback(async () => {
    const [rankingDados, solicitacoesDados] = await Promise.all([
      carregarRankingSocial(db),
      listarSolicitacoesRecebidas(db),
    ]);
    setRanking(rankingDados);
    setSolicitacoes(solicitacoesDados);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      setCarregando(true);
      Promise.all([carregarRankingSocial(db), listarSolicitacoesRecebidas(db)])
        .then(([rankingDados, solicitacoesDados]) => {
          if (!ativo) return;
          setRanking(rankingDados);
          setSolicitacoes(solicitacoesDados);
        })
        .catch(() => {
          if (ativo)
            aviso("Erro", "Não foi possível carregar o ranking social.");
        })
        .finally(() => {
          if (ativo) setCarregando(false);
        });
      return () => {
        ativo = false;
      };
    }, [db]),
  );

  async function adicionarAmigo() {
    if (adicionando) return;
    setAdicionando(true);
    try {
      await enviarSolicitacaoAmizade(db, apelidoAmigo);
      setApelidoAmigo("");
      await recarregarDados();
      aviso(
        "Solicitação enviada",
        "A pessoa precisa aceitar para entrar no seu ranking.",
      );
    } catch (erro) {
      aviso(
        "Não foi possível adicionar",
        erro instanceof Error ? erro.message : "Tente novamente.",
      );
    } finally {
      setAdicionando(false);
    }
  }

  async function aceitarSolicitacao(solicitanteId: number) {
    if (processandoSolicitacao !== null) return;
    setProcessandoSolicitacao(solicitanteId);
    try {
      await aceitarSolicitacaoAmizade(db, solicitanteId);
      await recarregarDados();
      aviso("Amizade aceita", "A pessoa agora aparece no seu ranking.");
    } catch (erro) {
      aviso(
        "Não foi possível aceitar",
        erro instanceof Error ? erro.message : "Tente novamente.",
      );
    } finally {
      setProcessandoSolicitacao(null);
    }
  }

  async function recusarSolicitacao(solicitanteId: number) {
    if (processandoSolicitacao !== null) return;
    setProcessandoSolicitacao(solicitanteId);
    try {
      await recusarSolicitacaoAmizade(db, solicitanteId);
      await recarregarDados();
    } catch (erro) {
      aviso(
        "Não foi possível recusar",
        erro instanceof Error ? erro.message : "Tente novamente.",
      );
    } finally {
      setProcessandoSolicitacao(null);
    }
  }

  const amigos = ranking.filter((pessoa) => !pessoa.usuarioAtual);
  const usuarioAtual = ranking.find((pessoa) => pessoa.usuarioAtual);
  const maiorValor = Math.max(
    1,
    ...ranking.map((pessoa) => pessoa.atividadesConcluidas),
  );

  function situacao(pessoa: AmigoRanking) {
    if (pessoa.usuarioAtual) return "Você";
    if (!usuarioAtual) return "Amigo";
    if (pessoa.atividadesConcluidas > usuarioAtual.atividadesConcluidas) {
      return "À sua frente";
    }
    if (pessoa.atividadesConcluidas === usuarioAtual.atividadesConcluidas) {
      return "Empatado";
    }
    return "Atrás de você";
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: cores.fundo }]}
      edges={["top"]}
    >
      <CabecalhoProgresso />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.select({ ios: "padding", android: "height" })}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.titulo, { color: cores.texto }]}>Social</Text>
          <Text style={[styles.subtitulo, { color: cores.textoSecundario }]}>
            Compare atividades concluídas com seus amigos.
          </Text>

          {solicitacoes.length > 0 ? (
            <View style={styles.secaoSolicitacoes}>
              <Text style={[styles.rotulo, { color: cores.texto }]}>
                Solicitações recebidas
              </Text>
              {solicitacoes.map((solicitacao) => (
                <View
                  key={solicitacao.id}
                  style={[
                    styles.cartaoSolicitacao,
                    { backgroundColor: cores.superficieSuave },
                  ]}
                >
                  <Text
                    style={[styles.nomeSolicitacao, { color: cores.texto }]}
                  >
                    {solicitacao.apelido}
                  </Text>
                  <View style={styles.acoesSolicitacao}>
                    <View style={styles.acaoFlex}>
                      <Button
                        label="Aceitar"
                        onPress={() => aceitarSolicitacao(solicitacao.id)}
                        disabled={processandoSolicitacao !== null}
                      />
                    </View>
                    <View style={styles.acaoFlex}>
                      <Button
                        label="Recusar"
                        onPress={() => recusarSolicitacao(solicitacao.id)}
                        disabled={processandoSolicitacao !== null}
                        style={styles.botaoRecusar}
                      />
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {amigos.length === 0 && !carregando ? (
            <View
              style={[
                styles.estadoVazio,
                { backgroundColor: cores.superficieSuave },
              ]}
            >
              <Text style={[styles.estadoTitulo, { color: cores.texto }]}>
                Seu ranking começa com um amigo
              </Text>
              <Text
                style={[styles.estadoTexto, { color: cores.textoSecundario }]}
              >
                Adicione alguém pelo apelido para comparar o progresso em
                atividades.
              </Text>
            </View>
          ) : null}

          <View style={styles.formulario}>
            <Text style={[styles.rotulo, { color: cores.texto }]}>
              Adicionar por apelido
            </Text>
            <Input
              value={apelidoAmigo}
              onChangeText={setApelidoAmigo}
              placeholder="Apelido da pessoa"
              placeholderTextColor={cores.textoSecundario}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={adicionarAmigo}
            />
            <Button
              label={adicionando ? "Adicionando..." : "Adicionar amigo"}
              onPress={adicionarAmigo}
              disabled={adicionando || !apelidoAmigo.trim()}
              style={amigos.length === 0 ? styles.botaoEmDestaque : undefined}
            />
          </View>

          {amigos.length > 0 ? (
            <View style={styles.secaoGrafico}>
              <View style={styles.cabecalhoGrafico}>
                <Text style={[styles.tituloGrafico, { color: cores.texto }]}>
                  Atividades concluídas
                </Text>
                {usuarioAtual ? (
                  <Text style={{ color: cores.textoSecundario }}>
                    Você: {usuarioAtual.atividadesConcluidas}
                  </Text>
                ) : null}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.grafico}>
                  {ranking.map((pessoa) => {
                    const altura = Math.max(
                      8,
                      (pessoa.atividadesConcluidas / maiorValor) *
                        ALTURA_MAXIMA,
                    );
                    return (
                      <View key={pessoa.id} style={styles.coluna}>
                        <Text style={[styles.contagem, { color: cores.texto }]}>
                          {pessoa.atividadesConcluidas}
                        </Text>
                        <View
                          style={[
                            styles.barra,
                            {
                              height: altura,
                              backgroundColor: pessoa.usuarioAtual
                                ? cores.destaque
                                : cores.borda,
                            },
                          ]}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.apelido,
                            { color: cores.texto },
                            pessoa.usuarioAtual && styles.apelidoAtual,
                          ]}
                        >
                          {pessoa.usuarioAtual ? "Você" : pessoa.apelido}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.situacao,
                            {
                              color:
                                pessoa.atividadesConcluidas >
                                (usuarioAtual?.atividadesConcluidas ?? 0)
                                  ? cores.destaque
                                  : cores.textoSecundario,
                            },
                          ]}
                        >
                          {situacao(pessoa)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          ) : null}

          {carregando ? (
            <Text style={[styles.carregando, { color: cores.textoSecundario }]}>
              Carregando ranking...
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 110,
    gap: 16,
  },
  titulo: { fontSize: 25, fontFamily: "Baloo2_700Bold" },
  subtitulo: { fontSize: 15, marginTop: -14 },
  estadoVazio: {
    padding: 16,
    gap: 5,
    borderRadius: 12,
  },
  estadoTitulo: { fontSize: 18, fontFamily: "Baloo2_700Bold" },
  estadoTexto: { fontSize: 14, lineHeight: 20 },
  formulario: { gap: 10, marginTop: 4 },
  rotulo: { fontSize: 15, fontWeight: "700" },
  secaoSolicitacoes: { gap: 10 },
  cartaoSolicitacao: { borderRadius: 12, padding: 14, gap: 10 },
  nomeSolicitacao: { fontSize: 16, fontWeight: "700" },
  acoesSolicitacao: { flexDirection: "row", gap: 10 },
  acaoFlex: { flex: 1 },
  botaoRecusar: { backgroundColor: "#C62828" },
  botaoEmDestaque: {
    height: 54,
  },
  secaoGrafico: { marginTop: 8, gap: 14 },
  cabecalhoGrafico: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  tituloGrafico: { fontSize: 17, fontFamily: "Baloo2_700Bold" },
  grafico: {
    minHeight: 270,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
    paddingHorizontal: 4,
    paddingTop: 20,
  },
  coluna: {
    width: 76,
    minHeight: 250,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  contagem: { fontSize: 14, fontWeight: "700" },
  barra: { width: 38, borderTopLeftRadius: 7, borderTopRightRadius: 7 },
  apelido: { maxWidth: 74, fontSize: 12, textAlign: "center" },
  apelidoAtual: { fontWeight: "700" },
  situacao: { maxWidth: 74, fontSize: 10, textAlign: "center" },
  carregando: { textAlign: "center", marginTop: 20 },
});
