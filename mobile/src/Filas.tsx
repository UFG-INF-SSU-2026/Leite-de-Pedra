import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { FilaAgora, Filas, Semaforo } from './api'
import { useSessao } from './sessao'
import { Botao, Cartao, Erro, nomeDaFila, Paragrafo, textoEspera, useCores } from './ui'

// Qual fila procurar, ao vivo. A regra é do backend (GET /filas): a recomendada
// é a de melhor semáforo e, entre iguais, a de menor espera. Assim, com a Fila A
// cheia o app manda para a B e vice-versa; com as duas cheias, para a que libera
// primeiro, com o tempo médio até a pessoa entrar.

// ponytail: consulta a cada 3 s com a tela aberta (o mesmo atraso do painel);
// push por WebSocket se precisar de menos.
const INTERVALO_MS = 3000

export const SEMAFORO: Record<Semaforo, { texto: string; cor: string }> = {
  livre: { texto: 'Tranquila', cor: '#1d9a52' },
  atencao: { texto: 'Movimentada', cor: '#c98a00' },
  bloqueada: { texto: 'Cheia', cor: '#c4321f' },
}

export function useFilas() {
  const { sessao, api } = useSessao()
  const [filas, setFilas] = useState<Filas | null>(null)
  const [semConexao, setSemConexao] = useState(false)
  const [mudouPara, setMudouPara] = useState<string | null>(null)
  const anterior = useRef<string | null>(null)

  useFocusEffect(useCallback(() => {
    if (!sessao) return
    let ativa = true
    const atualizar = () => api<Filas>('/filas')
      .then(novas => {
        if (!ativa) return
        // Destaca a troca de fila enquanto a pessoa está olhando.
        if (anterior.current && novas.recomendada && novas.recomendada !== anterior.current) setMudouPara(novas.recomendada)
        anterior.current = novas.recomendada
        setFilas(novas)
        setSemConexao(false)
      })
      .catch(() => ativa && setSemConexao(true))
    atualizar()
    const relogio = setInterval(atualizar, INTERVALO_MS)
    return () => { ativa = false; clearInterval(relogio) }
  }, [api, sessao]))

  return { filas, semConexao, mudouPara, dispensarMudanca: () => setMudouPara(null) }
}

function AoVivo({ semConexao }: { semConexao: boolean }) {
  const cores = useCores()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: semConexao ? cores.suave : '#1d9a52' }} />
      <Text style={{ color: cores.suave, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>
        {semConexao ? 'RECONECTANDO' : 'AO VIVO'}
      </Text>
    </View>
  )
}

function LinhaFila({ fila }: { fila: FilaAgora }) {
  const cores = useCores()
  const espera = textoEspera(fila.tempoEsperaEstimado)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: SEMAFORO[fila.semaforo].cor }} />
      <Text style={{ color: cores.texto, fontSize: 15, fontWeight: '600', width: 64 }}>{nomeDaFila(fila.filaId)}</Text>
      <Text style={{ color: cores.suave, fontSize: 15, flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
        {SEMAFORO[fila.semaforo].texto} · {fila.ocupacao} {fila.ocupacao === 1 ? 'pessoa' : 'pessoas'}
        {espera ? ` · ${espera}` : ''}
      </Text>
    </View>
  )
}

// Com ingressoId, mostra os botões "Entrei na fila": o backend conta a chegada como
// se a pessoa tivesse passado pelo sensor de entrada daquela fila.
export function PainelFilas({ ingressoId }: { ingressoId?: string }) {
  const cores = useCores()
  const { api } = useSessao()
  const { filas, semConexao, mudouPara, dispensarMudanca } = useFilas()
  const [entrou, setEntrou] = useState<string | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [erroEntrada, setErroEntrada] = useState<string | null>(null)

  const entrarNaFila = async (filaId: string) => {
    setEnviando(filaId)
    setErroEntrada(null)
    try {
      await api(`/ingressos/${ingressoId}/fila`, { metodo: 'POST', corpo: { filaId } })
      setEntrou(filaId)
    } catch (e) {
      setErroEntrada((e as Error).message)
    } finally {
      setEnviando(null)
    }
  }

  if (!filas?.recomendada) {
    return (
      <Cartao style={{ gap: 10 }}>
        <AoVivo semConexao={semConexao} />
        <Text style={{ color: cores.texto, fontSize: 18, fontWeight: '700' }}>Filas de entrada</Text>
        <Paragrafo>
          {filas ? 'Ainda sem movimento nas filas. Siga a sinalização do local.' : 'Buscando a situação das filas…'}
        </Paragrafo>
      </Cartao>
    )
  }

  const recomendada = filas.filas.find(f => f.filaId === filas.recomendada)!
  const todasCheias = filas.filas.every(f => f.semaforo === 'bloqueada')
  const cheiasEvitadas = filas.filas.filter(f => f.semaforo === 'bloqueada' && f.filaId !== filas.recomendada)
  const espera = textoEspera(recomendada.tempoEsperaEstimado)
  const todas = filas.filas.length === 2 ? 'As duas filas estão cheias' : 'Todas as filas estão cheias'

  const titulo = todasCheias ? todas : `Vá para a ${nomeDaFila(recomendada.filaId)}`
  const detalhe = todasCheias
    ? `A ${nomeDaFila(recomendada.filaId)} anda mais rápido: você entra ${espera ? `em ${espera}` : 'assim que ela liberar'}.`
    : cheiasEvitadas.length
      ? `A ${cheiasEvitadas.map(f => nomeDaFila(f.filaId)).join(' e a ')} está cheia. ${espera ? `Aqui, a espera é de ${espera}.` : ''}`
      : espera ? `Espera de ${espera}.` : 'É a fila mais rápida agora.'

  return (
    <Cartao style={{ gap: 12, borderColor: todasCheias ? SEMAFORO.bloqueada.cor : cores.linha, borderWidth: todasCheias ? 1.5 : StyleSheet.hairlineWidth }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AoVivo semConexao={semConexao} />
        <Text style={{ color: cores.suave, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>QUAL FILA?</Text>
      </View>

      {mudouPara && !todasCheias && (
        <Text accessibilityRole="alert" onPress={dispensarMudanca}
          style={[estilos.mudou, { backgroundColor: cores.destaqueFundo, color: cores.destaque }]}>
          Mudou! Agora a melhor opção é a {nomeDaFila(mudouPara)}.
        </Text>
      )}

      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${titulo}. ${detalhe}`}>
        <Text style={{ color: todasCheias ? SEMAFORO.bloqueada.cor : cores.texto, fontSize: todasCheias ? 24 : 32, fontWeight: '800' }}>
          {titulo}
        </Text>
        <Text style={{ color: cores.texto, fontSize: 16, lineHeight: 22, marginTop: 4 }}>{detalhe}</Text>
      </View>

      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: cores.linha }} />
      {filas.filas.map(f => <LinhaFila key={f.filaId} fila={f} />)}

      {ingressoId && (entrou ? (
        <Paragrafo>Você entrou na {nomeDaFila(entrou)}. Na catraca, mostre o QR abaixo.</Paragrafo>
      ) : (
        <View style={{ gap: 8 }}>
          {filas.filas.map(f => (
            <Botao key={f.filaId} titulo={`Entrei na ${nomeDaFila(f.filaId)}`}
              secundario={f.filaId !== filas.recomendada} carregando={enviando === f.filaId}
              desativado={enviando !== null} aoTocar={() => entrarNaFila(f.filaId)} />
          ))}
          <Erro mensagem={erroEntrada} />
        </View>
      ))}
    </Cartao>
  )
}

const estilos = StyleSheet.create({
  mudou: { padding: 10, borderRadius: 10, fontSize: 15, fontWeight: '700', overflow: 'hidden' },
})
